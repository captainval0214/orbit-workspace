from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session

from .database import ROOT
from .schemas import ActivityRead, InsightsRead, TaskInput, TaskRead
from .services import TaskNotFound, WorkspaceService

templates = Jinja2Templates(directory=str(ROOT / "templates"))
pages = APIRouter()
api = APIRouter(prefix="/api")


def get_db(request: Request):
    with request.app.state.sessions() as db:
        yield db


def get_service(
    db: Annotated[Session, Depends(get_db)],
    workspace: Annotated[UUID, Header(alias="X-Demo-Workspace")],
):
    return WorkspaceService(db, workspace)


Service = Annotated[WorkspaceService, Depends(get_service)]


@pages.get("/", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/board", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/calendar", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/timeline", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/team", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/activity", response_class=HTMLResponse, include_in_schema=False)
@pages.get("/insights", response_class=HTMLResponse, include_in_schema=False)
def workspace_page(request: Request):
    return templates.TemplateResponse(request=request, name="workspace.html")


@api.get("/tasks", response_model=list[TaskRead])
def list_tasks(service: Service):
    return service.tasks()


@api.post("/tasks", response_model=TaskRead, status_code=201)
def create_task(data: TaskInput, service: Service):
    return service.create(data)


@api.put("/tasks/{task_id}", response_model=TaskRead)
def update_task(task_id: int, data: TaskInput, service: Service):
    try:
        return service.update(task_id, data)
    except TaskNotFound:
        raise HTTPException(status_code=404, detail="Task not found.") from None


@api.delete("/tasks/{task_id}")
def delete_task(task_id: int, service: Service):
    try:
        service.delete(task_id)
    except TaskNotFound:
        raise HTTPException(status_code=404, detail="Task not found.") from None
    return {"deleted": True}


@api.get("/activity", response_model=list[ActivityRead])
def list_activity(service: Service):
    return service.activity()


@api.get("/insights", response_model=InsightsRead)
def workspace_insights(service: Service, days: Annotated[int, Query(ge=7, le=90)] = 30):
    return service.insights(days)


@api.post("/demo/reset")
def reset_demo(service: Service):
    service.reset()
    return {"reset": True}
