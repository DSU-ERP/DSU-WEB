import { scopeFrom } from "../../student/lib/scope";

/**
 * Officer "Student tools" (tests, events and notices for students) manage
 * features students only have when STUDENT_PORTAL_SCOPE is "full". In
 * placement mode the tab is shown greyed out and its pages and API are off.
 * Server only: reads the environment.
 */
export const studentToolsEnabled = () => scopeFrom(process.env.STUDENT_PORTAL_SCOPE) === "full";
