import { NextResponse } from "next/server";
import {
  calculateAgeFromDob,
  formatDateTimeIST,
  formatIndianPhone,
  generateId,
  validatePhoneNumber,
  validatePinCode,
} from "@/lib/utils";
import {
  hashPassword,
  signSessionToken,
  type UserCredentialRecord,
} from "@/server/auth";
import { mutateServerStore, sanitizeUserForClient } from "@/server/store";
import type { Patient } from "@/types/index";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      dob?: string;
      gender?: Patient["gender"];
      countryCode?: string;
      phoneDigits?: string;
      houseNo?: string;
      area?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      bloodGroup?: string;
      emergencyContact?: string;
      medicalConditions?: string;
    };

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const dob = typeof body.dob === "string" ? body.dob : "";
    const countryCode = typeof body.countryCode === "string" ? body.countryCode : "+91";
    const phoneDigits = typeof body.phoneDigits === "string" ? body.phoneDigits : "";
    const houseNo = typeof body.houseNo === "string" ? body.houseNo.trim() : "";
    const area = typeof body.area === "string" ? body.area.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const stateName = typeof body.state === "string" ? body.state.trim() : "";
    const pinCode = typeof body.pinCode === "string" ? body.pinCode.trim() : "";

    if (!fullName || !email.includes("@") || password.length < 8 || !dob) {
      return NextResponse.json(
        { error: "Valid full name, email, DOB, and password (8+ chars) are required." },
        { status: 400 }
      );
    }

    const age = calculateAgeFromDob(dob);
    if (age === null) {
      return NextResponse.json(
        { error: "Invalid date of birth." },
        { status: 400 }
      );
    }

    const phoneCheck = validatePhoneNumber(countryCode, phoneDigits);
    if (!phoneCheck.valid) {
      return NextResponse.json(
        { error: phoneCheck.error ?? "Invalid phone number." },
        { status: 400 }
      );
    }

    if (!houseNo || !area || !city || !stateName || !validatePinCode(pinCode)) {
      return NextResponse.json(
        { error: "Complete Indian address including valid 6-digit PIN code is required." },
        { status: 400 }
      );
    }

    const formattedPhone = formatIndianPhone(countryCode, phoneCheck.cleaned);
    const formattedAddress = `${houseNo}, ${area}, ${city}, ${stateName} - ${pinCode}`;

    const outcome = await mutateServerStore((store) => {
      if (store.users.some((u) => u.email.toLowerCase() === email)) {
        return { duplicate: true as const };
      }

      const patientId = generateId("PAT-2027", store.workspace.patients.length);
      const now = new Date().toISOString();

      const patient: Patient = {
        id: patientId,
        fullName,
        age,
        dob,
        gender: body.gender === "Male" || body.gender === "Other" ? body.gender : "Female",
        countryCode,
        phone: formattedPhone,
        email,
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
        emergencyContact:
          typeof body.emergencyContact === "string" && body.emergencyContact.trim()
            ? body.emergencyContact.trim()
            : "Not provided",
        medicalHistory: "Self-registered patient profile.",
        registeredAt: now,
      };

      const creds = hashPassword(password);
      const userRecord: UserCredentialRecord = {
        id: `USER-${patientId}`,
        name: fullName,
        email,
        phone: formattedPhone,
        role: "Patient",
        department: "Outpatient Care",
        title: `Registered Patient · ${patientId}`,
        patientId,
        passwordSalt: creds.salt,
        passwordHash: creds.hash,
        createdAt: now,
      };

      store.workspace.patients = [patient, ...store.workspace.patients];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "patient_registered" as const,
          title: "Patient self-registered",
          description: `${patient.fullName} registered with ID ${patient.id} (${patient.city})`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);
      store.users.push(userRecord);

      return { duplicate: false as const, patient, userRecord };
    });

    if (outcome.duplicate) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const cleanUser = sanitizeUserForClient(outcome.userRecord);
    const token = signSessionToken(cleanUser);
    return NextResponse.json(
      { token, user: cleanUser, patient: outcome.patient },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Patient registration failed." },
      { status: 400 }
    );
  }
}
