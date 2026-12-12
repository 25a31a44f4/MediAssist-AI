import { NextResponse } from "next/server";
import {
  calculateAgeFromDob,
  formatDateTimeIST,
  formatIndianPhone,
  generateId,
  validatePhoneNumber,
  validatePinCode,
} from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { Patient } from "@/types/index";

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Partial<Patient> & {
      phoneDigits?: string;
      emergencyName?: string;
      emergencyCode?: string;
      emergencyDigits?: string;
    };

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const dob = typeof body.dob === "string" ? body.dob : "";
    const parsedAge =
      typeof body.age === "number" && Number.isFinite(body.age)
        ? body.age
        : calculateAgeFromDob(dob) ?? -1;

    if (!fullName || !dob || parsedAge < 0 || parsedAge > 130) {
      return NextResponse.json(
        { error: "Valid full name, date of birth, and age (0–130) are required." },
        { status: 400 }
      );
    }

    const countryCode = typeof body.countryCode === "string" ? body.countryCode : "+91";
    const phoneDigits =
      typeof body.phoneDigits === "string"
        ? body.phoneDigits
        : typeof body.phone === "string"
        ? body.phone.replace(/\D/g, "").slice(-10)
        : "";
    const phoneCheck = validatePhoneNumber(countryCode, phoneDigits);
    if (!phoneCheck.valid) {
      return NextResponse.json(
        { error: phoneCheck.error ?? "Invalid mobile number." },
        { status: 400 }
      );
    }

    const houseNo = typeof body.houseNo === "string" ? body.houseNo.trim() : "";
    const area = typeof body.area === "string" ? body.area.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const stateName = typeof body.state === "string" ? body.state.trim() : "";
    const pinCode = typeof body.pinCode === "string" ? body.pinCode.trim() : "";

    if (!houseNo || !area || !city || !stateName || !validatePinCode(pinCode)) {
      return NextResponse.json(
        { error: "Complete Indian address with valid 6-digit PIN code is required." },
        { status: 400 }
      );
    }

    let formattedEmergency =
      typeof body.emergencyContact === "string" && body.emergencyContact.trim()
        ? body.emergencyContact.trim()
        : "Not provided";
    if (body.emergencyDigits && body.emergencyDigits.trim()) {
      const emCheck = validatePhoneNumber(
        body.emergencyCode || "+91",
        body.emergencyDigits
      );
      if (!emCheck.valid) {
        return NextResponse.json(
          { error: `Emergency Contact: ${emCheck.error}` },
          { status: 400 }
        );
      }
      formattedEmergency = `${body.emergencyName?.trim() || "Contact"} (${formatIndianPhone(
        body.emergencyCode || "+91",
        emCheck.cleaned
      )})`;
    }

    const formattedPhone = formatIndianPhone(countryCode, phoneCheck.cleaned);
    const formattedAddress = `${houseNo}, ${area}, ${city}, ${stateName} - ${pinCode}`;

    const outcome = await mutateServerStore((store) => {
      const newPatient: Patient = {
        id: generateId("PAT-2027", store.workspace.patients.length),
        fullName,
        age: parsedAge,
        dob,
        gender:
          body.gender === "Male" || body.gender === "Other"
            ? body.gender
            : "Female",
        countryCode,
        phone: formattedPhone,
        email: typeof body.email === "string" ? body.email.trim() : "",
        houseNo,
        area,
        city,
        state: stateName,
        pinCode,
        address: formattedAddress,
        bloodGroup: typeof body.bloodGroup === "string" && body.bloodGroup ? body.bloodGroup : "O+",
        medicalConditions:
          typeof body.medicalConditions === "string" && body.medicalConditions.trim()
            ? body.medicalConditions.trim()
            : "None reported",
        emergencyContact: formattedEmergency,
        medicalHistory:
          typeof body.medicalHistory === "string" && body.medicalHistory.trim()
            ? body.medicalHistory.trim()
            : "No prior history recorded.",
        registeredAt: new Date().toISOString(),
      };

      store.workspace.patients = [newPatient, ...store.workspace.patients];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "patient_registered" as const,
          title: "New patient registered",
          description: `${newPatient.fullName} assigned ID ${newPatient.id} (${newPatient.city})`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);

      return {
        patient: newPatient,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to register patient." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Partial<Patient> & {
      id?: string;
      phoneDigits?: string;
      emergencyName?: string;
      emergencyCode?: string;
      emergencyDigits?: string;
    };

    const targetId = typeof body.id === "string" ? body.id.trim() : "";
    if (!targetId) {
      return NextResponse.json({ error: "Patient ID is required." }, { status: 400 });
    }

    if (auth.user.role === "Patient" && auth.user.patientId !== targetId) {
      return NextResponse.json(
        { error: "Patients may only update their own profile." },
        { status: 403 }
      );
    }

    const countryCode = typeof body.countryCode === "string" ? body.countryCode : "+91";
    let formattedPhone: string | undefined;
    if (body.phoneDigits) {
      const phoneCheck = validatePhoneNumber(countryCode, body.phoneDigits);
      if (!phoneCheck.valid) {
        return NextResponse.json(
          { error: phoneCheck.error ?? "Invalid mobile number." },
          { status: 400 }
        );
      }
      formattedPhone = formatIndianPhone(countryCode, phoneCheck.cleaned);
    }

    if (body.pinCode && !validatePinCode(body.pinCode)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit Indian PIN code." },
        { status: 400 }
      );
    }

    let formattedEmergency = body.emergencyContact;
    if (body.emergencyDigits && body.emergencyDigits.trim()) {
      const emCheck = validatePhoneNumber(
        body.emergencyCode || "+91",
        body.emergencyDigits
      );
      if (!emCheck.valid) {
        return NextResponse.json(
          { error: `Emergency Contact: ${emCheck.error}` },
          { status: 400 }
        );
      }
      formattedEmergency = `${body.emergencyName?.trim() || "Contact"} (${formatIndianPhone(
        body.emergencyCode || "+91",
        emCheck.cleaned
      )})`;
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.patients.findIndex((p) => p.id === targetId);
      if (idx < 0) return null;

      const cur = store.workspace.patients[idx];
      const nextHouse = body.houseNo?.trim() ?? cur.houseNo ?? "";
      const nextArea = body.area?.trim() ?? cur.area ?? "";
      const nextCity = body.city?.trim() ?? cur.city ?? "";
      const nextState = body.state?.trim() ?? cur.state ?? "";
      const nextPin = body.pinCode?.trim() ?? cur.pinCode ?? "";
      const nextAddress =
        nextHouse && nextArea && nextCity && nextState && nextPin
          ? `${nextHouse}, ${nextArea}, ${nextCity}, ${nextState} - ${nextPin}`
          : cur.address;

      const updated: Patient = {
        ...cur,
        fullName: body.fullName?.trim() || cur.fullName,
        dob: body.dob || cur.dob,
        age:
          typeof body.age === "number" && Number.isFinite(body.age)
            ? body.age
            : cur.age,
        gender: body.gender ?? cur.gender,
        countryCode,
        phone: formattedPhone ?? cur.phone,
        email: body.email?.trim() ?? cur.email,
        houseNo: nextHouse,
        area: nextArea,
        city: nextCity,
        state: nextState,
        pinCode: nextPin,
        address: nextAddress,
        bloodGroup: body.bloodGroup || cur.bloodGroup,
        emergencyContact: formattedEmergency ?? cur.emergencyContact,
        medicalConditions:
          auth.user.role === "Patient"
            ? cur.medicalConditions
            : body.medicalConditions?.trim() ?? cur.medicalConditions,
        medicalHistory:
          auth.user.role === "Patient"
            ? cur.medicalHistory
            : body.medicalHistory?.trim() ?? cur.medicalHistory,
      };

      store.workspace.patients[idx] = updated;
      return {
        patient: updated,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if (!outcome) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Failed to update patient." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = requireRole(request, ["Admin"]);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Patient ID is required." }, { status: 400 });
  }

  const outcome = await mutateServerStore((store) => {
    const exists = store.workspace.patients.some((p) => p.id === id);
    if (!exists) return null;
    store.workspace.patients = store.workspace.patients.filter((p) => p.id !== id);
    return scopeWorkspaceForUser(store.workspace, auth.user);
  });

  if (!outcome) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }
  return NextResponse.json(outcome);
}
