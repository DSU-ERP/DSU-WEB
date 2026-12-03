"use client";
import { createContext, useContext } from "react";
import type { StudentScope } from "./scope";

/** The portal scope, provided by StudentShell from the server setting. */
const ScopeContext = createContext<StudentScope>("placement");
export const StudentScopeProvider = ScopeContext.Provider;
export const useStudentScope = () => useContext(ScopeContext);
