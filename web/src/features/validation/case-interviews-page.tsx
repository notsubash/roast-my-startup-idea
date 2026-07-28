"use client";

import { useCase } from "./case-shell";
import { InterviewsList } from "./interviews-list";

export function CaseInterviewsPage() {
  const { data } = useCase();
  return <InterviewsList interviews={data.interviews} showHeading={false} />;
}
