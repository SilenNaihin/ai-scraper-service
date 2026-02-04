"""
CapSolver implementation for solving reCAPTCHA challenges.
"""

import os
import asyncio
import aiohttp
import traceback
from urllib.parse import urlparse
from dataclasses import dataclass
from playwright.async_api import Page

from captcha_solver.solver_interface import CaptchaSolverInterface
from captcha_solver.RecaptchaSolution import CaptchaSolution, RecaptchaSolution
from captcha_solver.CaptchaSolvePipelineOutcome import (
    CaptchaSolvePipelineOutcome,
    WillAlwaysFailEvenWithIntervention,
    SolveSuccess,
    FailedToSolve,
)
from captcha_detection import CaptchaDescriptor, RecaptchaCaptcha, CloudflareCaptcha
from scraper_config import ProxyProfile
from common import JsonSerializable


@dataclass
class CapSolverTaskReady:
    solution: RecaptchaSolution


@dataclass
class CapSolverTaskProcessing:
    pass


@dataclass
class CapSolverTaskFailed:
    error_code: str | None
    error_description: str | None


CapSolverTaskResult = CapSolverTaskReady | CapSolverTaskProcessing | CapSolverTaskFailed


@dataclass
class CapSolverTaskPayload(JsonSerializable):
    type: str
    websiteURL: str
    websiteKey: str
    isInvisible: bool
    pageAction: str | None = None
    recaptchaDataSValue: str | None = None
    enterprisePayload: dict | None = None
    proxy: str | None = None
    
    def to_json(self) -> dict:
        result = {
            "type": self.type,
            "websiteURL": self.websiteURL,
            "websiteKey": self.websiteKey,
            "isInvisible": self.isInvisible,
        }
        
        if self.pageAction is not None:
            result["pageAction"] = self.pageAction
        
        if self.recaptchaDataSValue is not None:
            result["recaptchaDataSValue"] = self.recaptchaDataSValue
        
        if self.enterprisePayload is not None:
            result["enterprisePayload"] = self.enterprisePayload
        
        if self.proxy is not None:
            result["proxy"] = self.proxy
        
        return result


class CapSolver(CaptchaSolverInterface):
    BASE_URL = "https://api.capsolver.com"
    
    def __init__(self):
        api_key = os.environ.get('CAPSOLVER_API_KEY')
        if not api_key:
            raise ValueError("CAPSOLVER_API_KEY environment variable not set")
        self.api_key = api_key
    
    async def _create_task(self, task_payload: CapSolverTaskPayload) -> str:
        payload = {
            "clientKey": self.api_key,
            "task": task_payload.to_json()
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(f"{self.BASE_URL}/createTask", json=payload) as response:
                data = await response.json()
                
                if data.get("errorId"):
                    error_desc = data.get("errorDescription", "Unknown error")
                    raise Exception(f"CapSolver createTask error: {error_desc}")
                
                task_id = data.get("taskId")
                if not task_id:
                    raise Exception(f"No taskId in response: {data}")
                
                return task_id
    
    async def _get_task_result(self, task_id: str) -> CapSolverTaskResult:
        payload = {
            "clientKey": self.api_key,
            "taskId": task_id
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(f"{self.BASE_URL}/getTaskResult", json=payload) as response:
                data = await response.json()
                
                error_id = data.get("errorId", 0)
                if error_id > 0:
                    error_desc = data.get("errorDescription", "Unknown error")
                    raise Exception(f"CapSolver getTaskResult error: {error_desc}")
                
                status = data.get("status")
                
                match status:
                    case "ready":
                        solution_data = data.get("solution", {})
                        solution = RecaptchaSolution(
                            gRecaptchaResponse=solution_data.get("gRecaptchaResponse"),
                            userAgent=solution_data.get("userAgent"),
                            secChUa=solution_data.get("secChUa"),
                            createTime=solution_data.get("createTime"),
                            recaptcha_ca_t=solution_data.get("recaptcha-ca-t"),
                            recaptcha_ca_e=solution_data.get("recaptcha-ca-e")
                        )
                        return CapSolverTaskReady(solution=solution)
                    
                    case "failed":
                        return CapSolverTaskFailed(
                            error_code=data.get("errorCode"),
                            error_description=data.get("errorDescription")
                        )
                    
                    case "processing":
                        return CapSolverTaskProcessing()
                    
                    case _:
                        raise Exception(f"Unknown status: {status}")
    
    async def _poll_for_solution(self, task_id: str) -> RecaptchaSolution:
        max_attempts = 40
        
        for attempt in range(max_attempts):
            await asyncio.sleep(3)
            
            print(f"Polling for solution (attempt {attempt + 1}/{max_attempts})...")
            result = await self._get_task_result(task_id)
            
            match result:
                case CapSolverTaskReady(solution=solution):
                    return solution
                case CapSolverTaskProcessing():
                    continue
                case CapSolverTaskFailed(error_code=code, error_description=desc):
                    raise Exception(f"Task failed: {code} - {desc}")
        
        print("Timed out when polling for captcha solution.")
        raise Exception("Captcha solving timed out after 120 seconds")
    
    def _format_proxy_string(self, proxy_profile: ProxyProfile) -> str:
        parsed = urlparse(proxy_profile.url)
        
        protocol = parsed.scheme if parsed.scheme else "http"
        host = parsed.hostname if parsed.hostname else proxy_profile.url.split(':')[0]
        port = parsed.port if parsed.port else "80"
        
        return f"{protocol}:{host}:{port}:{proxy_profile.username}:{proxy_profile.password}"
    
    def _build_recaptcha_task_payload(self, captcha: RecaptchaCaptcha, proxy_profile: ProxyProfile) -> CapSolverTaskPayload:
        if captcha.is_enterprise:
            task_type = "ReCaptchaV2EnterpriseTask"
        else:
            task_type = "ReCaptchaV2TaskProxyLess"
        
        recaptcha_data_s_value: str | None = None
        enterprise_payload: dict[str, str] | None = None
        proxy = None
        
        # Weirdly, the s value has to be assigned in different ways depending on whether the
        # target site is using an enterprise captcha or not.
        # https://docs.capsolver.com/en/guide/captcha/ReCaptchaV2/
        if captcha.is_enterprise:
            proxy = self._format_proxy_string(proxy_profile)
            
            if captcha.s_value:
                enterprise_payload = {"s": captcha.s_value}
        else:
            if captcha.s_value:
                recaptcha_data_s_value = captcha.s_value
        
        return CapSolverTaskPayload(
            type=task_type,
            websiteURL=captcha.original_target_url,
            websiteKey=captcha.site_key,
            isInvisible=captcha.is_invisible,
            pageAction=captcha.sa_value,
            recaptchaDataSValue=recaptcha_data_s_value,
            enterprisePayload=enterprise_payload,
            proxy=proxy
        )
    
    async def solve_captcha(
        self, 
        captcha_descriptor: CaptchaDescriptor,
        page: Page,
        proxy_profile: ProxyProfile
    ) -> CaptchaSolvePipelineOutcome:
        try:
            match captcha_descriptor:
                case RecaptchaCaptcha() as recaptcha:
                    print("Solving reCAPTCHA with CapSolver...")
                    
                    task_id = await self._create_task(self._build_recaptcha_task_payload(recaptcha, proxy_profile))
                    print(f"Created CapSolver task: {task_id}")
                    
                    solution = await self._poll_for_solution(task_id)
                    print("Received solution from CapSolver")
                    
                    return SolveSuccess(solution=solution)
                
                case CloudflareCaptcha():
                    print("Cloudflare cannot be bypassed - even human solving is unreliable")
                    return WillAlwaysFailEvenWithIntervention(captcha_descriptor=captcha_descriptor)
                
                case _:
                    print(f"Unsupported captcha type: {type(captcha_descriptor).__name__}")
                    return FailedToSolve()
        
        except Exception as e:
            print(f"Error solving captcha: {e}")
            traceback.print_exc()
            return FailedToSolve()

