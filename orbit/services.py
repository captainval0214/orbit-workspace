from datetime import date, datetime, timedelta, timezone
from math import ceil

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .models import Activity, Task, Workspace

SEED = [
    ("Map onboarding journey", "Outline the first-time user experience.", "To do", "High", "Maya Chen", 2),
    ("Review brand guidelines", "Align typography and color tokens.", "To do", "Medium", "Alex Morgan", 4),
    ("Draft release notes", "Summarize the upcoming product update.", "To do", "Low", "Sam Rivera", 6),
    ("Build analytics overview", "Connect summary cards to live data.", "In progress", "High", "Jordan Lee", 1),
    ("Design workspace sidebar", "Explore navigation and active states.", "In progress", "Medium", "Maya Chen", 3),
    ("Define event taxonomy", "Document core product events.", "In progress", "Medium", "Sam Rivera", 5),
    ("Audit component library", "Review reusable interface elements.", "Done", "Low", "Alex Morgan", -2),
    ("Set project milestones", "Agree on the initial delivery plan.", "Done", "High", "Jordan Lee", -1),
]


def seed_tasks(db, key):
    today = date.today()
    tasks = [Task(workspace_id=key, title=title, description=description, status=status,
                  priority=priority, owner=owner, due=(today + timedelta(days=offset)).isoformat())
             for title, description, status, priority, owner, offset in SEED]
    db.add_all(tasks)
    db.flush()
    now = datetime.now(timezone.utc)
    for index, kind, detail, days_ago in (
        (0, "created", "Assigned to Maya Chen", 6),
        (3, "moved", "To do → In progress", 4),
        (6, "completed", "In progress → Done", 2),
        (7, "completed", "In progress → Done", 0),
    ):
        task = tasks[index]
        db.add(Activity(workspace_id=key, task_id=task.id, title=task.title, kind=kind,
                        detail=detail, created_at=(now - timedelta(days=days_ago)).isoformat(timespec="seconds")))


class TaskNotFound(Exception):
    pass


class WorkspaceService:
    def __init__(self, db, key):
        self.db = db
        self.key = str(key)

    def ensure_workspace(self):
        if self.db.get(Workspace, self.key) is not None:
            return
        self.db.add(Workspace(id=self.key))
        try:
            self.db.flush()
        except IntegrityError:
            # Another request created this workspace first.
            self.db.rollback()
            return
        seed_tasks(self.db, self.key)
        self.db.commit()

    def tasks(self):
        self.ensure_workspace()
        return self.db.scalars(select(Task).where(Task.workspace_id == self.key).order_by(Task.id)).all()

    def activity(self):
        self.ensure_workspace()
        return self.db.scalars(select(Activity).where(Activity.workspace_id == self.key)
                               .order_by(Activity.id.desc()).limit(200)).all()

    def insights(self, days):
        tasks = self.tasks()
        today = datetime.now(timezone.utc).date()
        start = today - timedelta(days=days - 1)
        completions = self.db.scalars(
            select(Activity.created_at).where(
                Activity.workspace_id == self.key, Activity.kind == "completed",
                Activity.created_at >= start.isoformat(),
                Activity.created_at < (today + timedelta(days=1)).isoformat(),
            )
        ).all()
        width = ceil(days / 7)
        buckets = []
        for offset in range(0, days, width):
            first = start + timedelta(days=offset)
            last = min(today, first + timedelta(days=width - 1))
            count = sum(first.isoformat() <= stamp[:10] <= last.isoformat() for stamp in completions)
            buckets.append(dict(start=first.isoformat(), end=last.isoformat(), completed=count))
        open_tasks = [task for task in tasks if task.status != "Done"]
        overdue = [task for task in open_tasks if task.due and task.due < today.isoformat()]
        soon = [task for task in open_tasks if task.due and
                today.isoformat() <= task.due < (today + timedelta(days=7)).isoformat()]
        workload = {}
        for task in tasks:
            row = workload.setdefault(task.owner, dict(owner=task.owner, open=0, done=0))
            row["done" if task.status == "Done" else "open"] += 1
        return dict(days=days, total=len(tasks), open=len(open_tasks),
                    completed=len(tasks) - len(open_tasks), overdue=len(overdue), due_soon=len(soon),
                    completions_in_period=len(completions), buckets=buckets,
                    workload=sorted(workload.values(), key=lambda row: (-row["open"], row["owner"])),
                    at_risk=sorted(overdue + soon, key=lambda task: task.due)[:8])

    def _task(self, task_id):
        task = self.db.scalar(select(Task).where(Task.id == task_id, Task.workspace_id == self.key))
        if task is None:
            raise TaskNotFound()
        return task

    def _record(self, task, kind, detail):
        self.db.add(Activity(workspace_id=self.key, task_id=task.id, title=task.title,
                             kind=kind, detail=detail,
                             created_at=datetime.now(timezone.utc).isoformat(timespec="seconds")))

    def create(self, data):
        self.ensure_workspace()
        task = Task(workspace_id=self.key, **data.model_dump())
        self.db.add(task)
        self.db.flush()
        self._record(task, "created", "Assigned to " + task.owner)
        self.db.commit()
        return task

    def update(self, task_id, data):
        task = self._task(task_id)
        old_status = task.status
        values = data.model_dump()
        changed = any(getattr(task, name) != value for name, value in values.items())
        for name, value in values.items():
            setattr(task, name, value)
        if old_status != task.status:
            self._record(task, "completed" if task.status == "Done" else "moved",
                         old_status + " → " + task.status)
        elif changed:
            self._record(task, "updated", "Task details updated")
        self.db.commit()
        return task

    def delete(self, task_id):
        task = self._task(task_id)
        self._record(task, "deleted", "Task removed from workspace")
        self.db.delete(task)
        self.db.commit()

    def reset(self):
        self.ensure_workspace()
        self.db.execute(delete(Activity).where(Activity.workspace_id == self.key))
        self.db.execute(delete(Task).where(Task.workspace_id == self.key))
        seed_tasks(self.db, self.key)
        self.db.commit()
