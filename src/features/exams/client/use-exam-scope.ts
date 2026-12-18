"use client";

import { useContext } from "react";
import { ExamScopeContext, type ExamScope } from "./exam-scope-provider";

export function useExamScope(): ExamScope {
  const value = useContext(ExamScopeContext);
  if (!value) throw new Error("useExamScope must be used within ExamScopeProvider");
  return value;
}
