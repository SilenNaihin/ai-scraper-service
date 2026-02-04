"""
reCAPTCHA solution application logic.
"""

import time
from playwright.async_api import Page

from captcha_solver.RecaptchaSolution import RecaptchaSolution


async def _try_data_callback_attribute(page: Page, token: str) -> bool:
    try:
        result = await page.evaluate("""
            (token) => {
                try {
                    const recaptchaElement = document.querySelector('[data-callback]');
                    if (recaptchaElement) {
                        const callbackName = recaptchaElement.getAttribute('data-callback');
                        if (typeof window[callbackName] === 'function') {
                            window[callbackName](token);
                            return callbackName;
                        }
                    }
                    return null;
                } catch (e) {
                    return null;
                }
            }
        """, token)
        
        if result:
            print(f"Triggered data-callback: {result}")
            return True
        return False
    except:
        return False


async def _try_grecaptcha_config_callback(page: Page, token: str) -> bool:
    try:
        result = await page.evaluate("""
            (token) => {
                try {
                    if (typeof window.___grecaptcha_cfg !== 'undefined') {
                        const clients = window.___grecaptcha_cfg.clients;
                        
                        // Dynamic discovery: Google obfuscates property names (l.l, O.O, etc.)
                        // Search by structure instead of hardcoded paths
                        for (let clientId in clients) {
                            const client = clients[clientId];
                            
                            // Traverse nested objects dynamically
                            for (let key1 in client) {
                                const level1 = client[key1];
                                if (level1 && typeof level1 === 'object') {
                                    for (let key2 in level1) {
                                        const level2 = level1[key2];
                                        if (level2 && typeof level2 === 'object') {
                                            // Look for callback functions
                                            if (typeof level2.callback === 'function') {
                                                level2.callback(token);
                                                return 'grecaptcha.callback';
                                            }
                                            if (typeof level2['promise-callback'] === 'function') {
                                                level2['promise-callback'](token);
                                                return 'grecaptcha.promise-callback';
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    return null;
                } catch (e) {
                    return null;
                }
            }
        """, token)
        
        if result:
            print(f"Triggered grecaptcha callback: {result}")
            return True
        return False
    except:
        return False


async def apply_recaptcha_solution(page: Page, solution: RecaptchaSolution) -> bool:
    token = solution.gRecaptchaResponse
    assert token is not None, "No gRecaptchaResponse in solution"
    
    # Check token age (tokens expire after 2 minutes)
    if solution.createTime:
        age_seconds = (time.time() * 1000 - solution.createTime) / 1000
        if age_seconds > 110:
            print(f"⚠ WARNING: Token is {age_seconds:.0f}s old (expires at 120s)")
    
    await page.evaluate("""
        (token) => {
            let field = document.querySelector('[name="g-recaptcha-response"]');
            
            if (!field) {
                // Create element if it doesn't exist (common in v3, SPAs)
                field = document.createElement('textarea');
                field.name = 'g-recaptcha-response';
                field.id = 'g-recaptcha-response';
                field.style.display = 'none';
                document.body.appendChild(field);
            }
            
            // Use .value exclusively - this is what forms submit
            field.value = token;
        }
    """, token)
    print("✓ Token injected into g-recaptcha-response using .value")
    
    # NOTE: These cookies are CapSolver-specific session parameters, NOT standard reCAPTCHA requirements
    # They're only returned by the solving service for certain site configurations
    # Standard reCAPTCHA only requires the _GRECAPTCHA cookie (set automatically by Google)
    cookies_to_add = []
    
    if solution.recaptcha_ca_t:
        cookies_to_add.append({
            'name': 'recaptcha-ca-t',
            'value': solution.recaptcha_ca_t,
            'domain': '.google.com',  # TODO: May need to be target site domain in some cases
            'path': '/'
        })
    
    if solution.recaptcha_ca_e:
        cookies_to_add.append({
            'name': 'recaptcha-ca-e',
            'value': solution.recaptcha_ca_e,
            'domain': '.google.com',  # TODO: May need to be target site domain in some cases
            'path': '/'
        })
    
    if cookies_to_add:
        await page.context.add_cookies(cookies_to_add)
        print(f"✓ Added {len(cookies_to_add)} CapSolver-specific cookies")
    
    if await _try_data_callback_attribute(page, token):
        return True
    
    if await _try_grecaptcha_config_callback(page, token):
        return True
    
    print("⚠ No callback found - proceeding without callback (normal for standard forms)")
    return True
