"use client";

import { useCase } from "./case-shell";
import { InterviewsList } from "./interviews-list";

export function CaseInterviewsPage() {
  const {
    data,
    workspaceId,
    focusInterviewId,
    openEditInterview,
  } = useCase();
  return (
    <InterviewsList
      interviews={data.interviews}
      assumptions={data.assumptions}
      workspaceId={workspaceId}
      showHeading={false}
      focusInterviewId={focusInterviewId}
      onEdit={openEditInterview}
    />
  );
}
