import { NextResponse } from "next/server";
import {
  formatDateTimeIST,
  formatINR,
  generateId,
  getTodayIso,
} from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { LabTestRequest } from "@/types/index";

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      patientId?: string;
      testName?: string;
      orderedBy?: string;
      priority?: "Routine" | "Urgent";
      charge?: number;
      consultationId?: string;
    };

    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const testName = typeof body.testName === "string" ? body.testName.trim() : "";
    if (!patientId || !testName) {
      return NextResponse.json(
        { error: "Patient and diagnostic test name are required." },
        { status: 400 }
      );
    }

    const charge =
      typeof body.charge === "number" && Number.isFinite(body.charge)
        ? Math.max(0, body.charge)
        : 450;

    const outcome = await mutateServerStore((store) => {
      const patient = store.workspace.patients.find((p) => p.id === patientId);
      if (!patient) return null;

      const newOrder: LabTestRequest = {
        id: generateId("LAB", store.workspace.labTests.length),
        patientId: patient.id,
        patientName: patient.fullName,
        testName,
        orderedBy:
          typeof body.orderedBy === "string" && body.orderedBy.trim()
            ? body.orderedBy.trim()
            : auth.user.name,
        priority: body.priority === "Urgent" ? "Urgent" : "Routine",
        status: "Requested",
        consultationId: body.consultationId,
        charge,
        requestedAt: getTodayIso(),
      };

      store.workspace.labTests = [newOrder, ...store.workspace.labTests];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "lab_uploaded" as const,
          title: "Lab test ordered",
          description: `${newOrder.testName} (${formatINR(
            newOrder.charge
          )}) requested for ${patient.fullName}`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);
      store.workspace.notifications = [
        {
          id: `NOTIF-${Date.now()}`,
          title: "New Lab Order",
          detail: `${newOrder.testName} (${newOrder.priority}) queued for ${patient.fullName}.`,
          category: "Lab" as const,
          read: false,
          timestamp: formatDateTimeIST(),
          patientId: patient.id,
        },
        ...store.workspace.notifications,
      ].slice(0, 20);

      return {
        labTest: newOrder,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if (!outcome) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create lab request." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      status?: LabTestRequest["status"];
      reportFileName?: string;
      reportSummary?: string;
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { error: "Lab request ID is required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.labTests.findIndex((t) => t.id === id);
      if (idx < 0) return null;

      const cur = store.workspace.labTests[idx];
      const nextStatus = body.status ?? cur.status;
      const updated: LabTestRequest = {
        ...cur,
        status: nextStatus,
        reportFileName:
          nextStatus === "Completed"
            ? body.reportFileName?.trim() ||
              cur.reportFileName ||
              `${cur.id.toLowerCase()}_report.pdf`
            : cur.reportFileName,
        reportSummary:
          nextStatus === "Completed"
            ? body.reportSummary?.trim() ||
              cur.reportSummary ||
              "Parameters reviewed within expected clinical reference range."
            : cur.reportSummary,
        uploadedAt:
          nextStatus === "Completed" ? new Date().toISOString() : cur.uploadedAt,
      };
      store.workspace.labTests[idx] = updated;

      if (nextStatus === "Completed") {
        store.workspace.activities = [
          {
            id: `ACT-${Date.now()}`,
            type: "lab_uploaded" as const,
            title: "Lab report published",
            description: `${updated.testName} results uploaded for ${updated.patientName} (${updated.patientId})`,
            timestamp: formatDateTimeIST(),
          },
          ...store.workspace.activities,
        ].slice(0, 20);
        store.workspace.notifications = [
          {
            id: `NOTIF-${Date.now()}`,
            title: "Lab Report Published",
            detail: `${updated.testName} report is now available for ${updated.patientName}.`,
            category: "Lab" as const,
            read: false,
            timestamp: formatDateTimeIST(),
            patientId: updated.patientId,
          },
          ...store.workspace.notifications,
        ].slice(0, 20);
      }

      return scopeWorkspaceForUser(store.workspace, auth.user);
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Lab test order not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Unable to update lab request." },
      { status: 400 }
    );
  }
}
