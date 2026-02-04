"""
API endpoints for evaluate workflow tasks.

This module contains all task endpoints related to evaluating workflows and tests.
"""

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from drf_spectacular.utils import extend_schema
from rest_framework import serializers

from endflow.common.permissions import IsAuthenticatedOrE2ETest
from endflow.common.base_serializer import BaseSerializer
from ask_llm.client import call_openai


class TaskRunWaitResultEvaluateWorkflowRequestSerializer(BaseSerializer):
    """Serializer for evaluate workflow task requests."""

    data_feed_id = serializers.IntegerField(help_text="ID of the data feed to evaluate")


class TaskRunWaitResultEvaluateWorkflowResponseSerializer(BaseSerializer):
    """Serializer for evaluate workflow task responses."""

    quality_score = serializers.IntegerField(help_text="Quality score from 1-5")
    quality_reasoning = serializers.CharField(
        help_text="AI reasoning for the quality score"
    )
    error = serializers.CharField(
        help_text="Error message if evaluation failed", required=False
    )


class EvaluateWorkflowErrorResponseSerializer(BaseSerializer):
    """Serializer for evaluate workflow error responses."""

    error = serializers.CharField(help_text="Error message")
    detail = serializers.CharField(
        help_text="Detailed error information", required=False
    )


class TaskRunWaitResultEvaluateWorkflowView(APIView):
    """
    Endpoint for evaluating workflow quality using AI analysis.

    This endpoint reuses the exact same prompt and logic from process_e2e_tests.py
    to evaluate how well the workflow results match the user input intent.
    """

    permission_classes = [IsAuthenticatedOrE2ETest]

    @extend_schema(
        operation_id="task_run_wait_result_evaluate_workflow",
        summary="Evaluate workflow quality",
        description="Analyze workflow results quality using AI to score relevance and filter classification accuracy",
        request=TaskRunWaitResultEvaluateWorkflowRequestSerializer,
        responses={
            200: TaskRunWaitResultEvaluateWorkflowResponseSerializer,
            400: EvaluateWorkflowErrorResponseSerializer,
            500: EvaluateWorkflowErrorResponseSerializer,
        },
    )
    def post(self, request, workspace_id):
        """Evaluate workflow quality using AI analysis."""
        serializer = TaskRunWaitResultEvaluateWorkflowRequestSerializer(
            data=request.data
        )
        if not serializer.is_valid(raise_exception=False):
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data_feed_id = serializer.validated_data["data_feed_id"]

        # Get the specific data feed by ID
        from endflow.data_feeds.models import DataFeed
        from endflow.workspaces.models import Workspace

        workspace = Workspace.objects.get(id=workspace_id)

        # Check if data feed exists
        data_feed_exists = DataFeed.objects.filter(
            id=data_feed_id, workspace=workspace
        ).exists()
        if not data_feed_exists:
            return Response(
                {
                    "quality_score": 1,
                    "quality_reasoning": "Data feed not found in workspace",
                    "error": "Data feed not found",
                },
                status=status.HTTP_200_OK,
            )

        data_feed = DataFeed.objects.get(id=data_feed_id, workspace=workspace)

        # Get the user input from the data feed
        user_input = (
            data_feed.user_input
            if hasattr(data_feed, "user_input") and data_feed.user_input
            else "Unknown user input"
        )

        # Fetch data dynamically using the same service as the data feeds API
        from functions.update_data_feed_data.services import (
            fetch_job_data_for_data_feed,
        )

        # Check if external HTTP calls are allowed
        if hasattr(request, "external_http_calls_allowed"):
            external_http_calls_allowed = request.external_http_calls_allowed
        else:
            external_http_calls_allowed = True

        feed_data = fetch_job_data_for_data_feed(
            data_feed=data_feed,
            page_size=data_feed.page_size,
            external_http_calls_allowed=external_http_calls_allowed,
        )

        # Count results
        results_count = 0
        if isinstance(feed_data, list):
            results_count = len(feed_data)
        elif isinstance(feed_data, dict) and "results" in feed_data:
            # Handle case where feed_data is a dict with 'results' key containing the actual job list
            results_count = (
                len(feed_data["results"])
                if isinstance(feed_data["results"], list)
                else 0
            )

        # Extract filter information if available
        filters_applied = []
        if hasattr(data_feed, "filters") and data_feed.filters:
            filters_applied = data_feed.filters

        # Create the evaluation prompt (reused from process_e2e_tests.py)
        # First prepare the sample data outside of f-string to avoid slice issues
        sample_data = "No jobs found"
        if isinstance(feed_data, list) and feed_data:
            sample_data = str(feed_data[:3])
        elif (
            isinstance(feed_data, dict)
            and "results" in feed_data
            and isinstance(feed_data["results"], list)
            and feed_data["results"]
        ):
            sample_data = str(feed_data["results"][:3])

        prompt = f"""You are evaluating the quality of a job search test result.

USER INPUT: "{user_input}"

TEST RESULTS:
- Number of jobs found: {results_count}
- Filters applied: {filters_applied}
- Sample job data: {sample_data}

Please evaluate this test on a scale of 1-5 based on:
1. RELEVANCE: How well do the results match the user's intent?
2. FILTER CLASSIFICATION: Are the right filters being applied?
3. DATA QUALITY: Are the results meaningful and diverse?

Scoring guidelines:
- 5: Perfect match, excellent filter classification, high-quality diverse results
- 4: Very good match with minor issues
- 3: Decent match but with noticeable gaps or irrelevant results
- 2: Poor match, significant issues with relevance or filters
- 1: Completely irrelevant or no results

Respond with ONLY a JSON object containing:
{{"quality_score": <1-5>, "reasoning": "<explanation>"}}"""

        # Call OpenAI API - skipping in e2e tests
        # Mock response for e2e test
        import os

        e2e_test_mode = (
            "E2E_TEST_MODE" in os.environ and os.environ["E2E_TEST_MODE"] == "1"
        )
        if e2e_test_mode:
            response = {
                "choices": [
                    {
                        "message": {
                            "content": '{"quality_score": 4, "reasoning": "This is a mock response for e2e testing."}'
                        }
                    }
                ]
            }
        else:
            request_body = {
                "messages": [{"role": "user", "content": prompt}],
                "model": "gpt-4",
                "temperature": 0.1,
            }
            response = call_openai(
                request_body=request_body, external_http_calls_allowed=True
            )

        if not response:
            return Response(
                {
                    "quality_score": 1,
                    "quality_reasoning": "Empty response from OpenAI API",
                    "error": "OpenAI API call failed",
                },
                status=status.HTTP_200_OK,
            )

        if "choices" not in response or not response["choices"]:
            return Response(
                {
                    "quality_score": 1,
                    "quality_reasoning": "Failed to get AI evaluation response",
                    "error": "OpenAI API call failed",
                },
                status=status.HTTP_200_OK,
            )

        ai_response = response["choices"][0]["message"]["content"].strip()

        # Parse the JSON response
        import json

        # Clean up the response if it contains markdown code blocks
        if ai_response.startswith("```json") or ai_response.startswith("```"):
            # Remove markdown code block formatting
            cleaned_response = (
                ai_response.replace("```json", "").replace("```", "").strip()
            )
            ai_response = cleaned_response

        # Parse the JSON response - let it crash if invalid
        result = json.loads(ai_response)

        # Use direct access instead of .get()
        if "quality_score" not in result:
            return Response(
                {
                    "quality_score": 1,
                    "quality_reasoning": "Missing quality_score in API response",
                    "error": "AI response processing failed",
                },
                status=status.HTTP_200_OK,
            )

        if "reasoning" not in result:
            return Response(
                {
                    "quality_score": result["quality_score"],
                    "quality_reasoning": "Missing reasoning in API response",
                    "error": "AI response processing failed",
                },
                status=status.HTTP_200_OK,
            )

        quality_score = result["quality_score"]
        quality_reasoning = result["reasoning"]

        response_data = {
            "quality_score": quality_score,
            "quality_reasoning": quality_reasoning,
        }

        return Response(response_data, status=status.HTTP_200_OK)
