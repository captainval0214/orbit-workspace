from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Status = Literal["To do", "In progress", "Done"]
Priority = Literal["High", "Medium", "Low"]


class TaskInput(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=400)
    status: Status = "To do"
    priority: Priority = "Medium"
    owner: str = Field(default="Unassigned", max_length=60)
    due: str = ""

    @field_validator("title")
    @classmethod
    def clean_title(cls, value):
        if not value.strip():
            raise ValueError("Enter a task title.")
        return value.strip()

    @field_validator("owner")
    @classmethod
    def clean_owner(cls, value):
        return value.strip() or "Unassigned"

    @field_validator("due")
    @classmethod
    def valid_date(cls, value):
        if value:
            if len(value) != 10 or date.fromisoformat(value).isoformat() != value:
                raise ValueError("Use YYYY-MM-DD.")
        return value


class TaskRead(TaskInput):
    model_config = ConfigDict(from_attributes=True)
    id: int


class ActivityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    task_id: int
    title: str
    kind: str
    detail: str
    created_at: str


class InsightBucket(BaseModel):
    start: str
    end: str
    completed: int


class WorkloadRow(BaseModel):
    owner: str
    open: int
    done: int


class InsightsRead(BaseModel):
    days: int
    total: int
    open: int
    completed: int
    overdue: int
    due_soon: int
    completions_in_period: int
    buckets: list[InsightBucket]
    workload: list[WorkloadRow]
    at_risk: list[TaskRead]
