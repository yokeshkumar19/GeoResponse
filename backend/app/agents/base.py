from dataclasses import dataclass, field
from datetime import datetime, timezone
import time
from typing import Any

from app.schemas.orchestration import AgentStatus, AgentStepTrace


@dataclass
class AgentExecutionContext:
    """Standardized output container returned by every specialised agent."""

    output_summary: dict[str, Any] = field(default_factory=dict)
    payload: Any = None
    errors: list[str] = field(default_factory=list)
    missing_information: list[str] = field(default_factory=list)
    uncertainties: list[str] = field(default_factory=list)
    skipped: bool = False


class BaseAgent:
    """Base class enforcing structured input/output and execution tracing."""

    agent_id: str = "base-agent"
    agent_name: str = "Base Agent"
    responsibility: str = ""

    def execute(
        self,
        input_summary: dict[str, Any],
        **kwargs: Any,
    ) -> tuple[AgentStepTrace, AgentExecutionContext]:
        started_at = datetime.now(timezone.utc)
        t0 = time.monotonic()
        ctx = AgentExecutionContext()

        try:
            ctx = self._run(input_summary=input_summary, **kwargs)
        except Exception as exc:
            ctx.errors.append(str(exc))

        duration_ms = round((time.monotonic() - t0) * 1000.0, 2)
        completed_at = datetime.now(timezone.utc)

        if ctx.errors:
            status: AgentStatus = "failed"
        elif ctx.skipped:
            status = "skipped"
        elif ctx.missing_information or ctx.uncertainties:
            status = "completed_with_warnings"
        else:
            status = "completed"

        trace = AgentStepTrace(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            responsibility=self.responsibility,
            status=status,
            started_at=started_at,
            completed_at=completed_at,
            duration_ms=duration_ms,
            input_summary=input_summary,
            output_summary=ctx.output_summary,
            errors=ctx.errors,
            missing_information=ctx.missing_information,
            uncertainties=ctx.uncertainties,
        )
        return trace, ctx

    def _run(self, input_summary: dict[str, Any], **kwargs: Any) -> AgentExecutionContext:
        raise NotImplementedError
