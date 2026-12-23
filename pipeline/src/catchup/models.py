"""Shapes the model fills in, and the finished draft that gets published."""

import random
from dataclasses import dataclass, field

from pydantic import BaseModel, Field


class ChoiceQuestion(BaseModel):
    topic_id: str
    prompt: str
    correct_answer: str
    wrong_answers: list[str] = Field(min_length=3, max_length=3)
    explanation: str


class OpenQuestion(BaseModel):
    topic_id: str
    prompt: str
    model_answer: str
    explanation: str = Field(description="What a good answer contains")


class Quiz(BaseModel):
    choices: list[ChoiceQuestion] = Field(min_length=4, max_length=4)
    open: OpenQuestion


class Story(BaseModel):
    headline: str
    what_happened: str
    why_it_matters: str
    sources: list[int] = Field(description="Numbers of the sources used, at least one")


class NewsDraft(BaseModel):
    title: str
    dek: str = Field(description="One sentence that sums up the issue")
    stories: list[Story]
    quiz: Quiz


class LessonDraft(BaseModel):
    title: str
    dek: str = Field(description="One sentence that says what the reader will be able to do")
    body_md: str = Field(description="Markdown. Cite sources as [1], [2]")
    quiz: Quiz


@dataclass
class Source:
    title: str
    url: str
    text: str
    item_id: int | None = None


@dataclass
class Draft:
    kind: str
    title: str
    dek: str
    body_md: str
    quiz: Quiz
    sources: list[Source]
    topic_id: str | None = None
    eval: dict = field(default_factory=dict)

    @property
    def words(self) -> int:
        return len(self.body_md.split())


def shuffled(question: ChoiceQuestion) -> tuple[list[str], int]:
    """Place the correct answer in code. Left alone, models favour certain positions."""
    options = [question.correct_answer, *question.wrong_answers]
    random.shuffle(options)
    return options, options.index(question.correct_answer)
