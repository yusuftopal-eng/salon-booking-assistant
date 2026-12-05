"use client";

import { useActionState, useMemo, useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { addPhoneAppointment, type ActionState } from "./actions";

interface Props {
  date: string;
  services: { id: string; name: string }[];
  staff: { id: string; name: string; serviceIds: string[] }[];
}

const selectClass =
  "w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

export function PhoneAppointmentForm({ date, services, staff }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    addPhoneAppointment,
    {},
  );
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const capable = useMemo(
    () => staff.filter((s) => s.serviceIds.includes(serviceId)),
    [staff, serviceId],
  );

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <Field label="Hizmet">
        <select
          name="serviceId"
          className={selectClass}
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Personel">
        <select
          name="staffId"
          className={selectClass}
          key={serviceId}
          defaultValue={state.values?.staffId}
        >
          {capable.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tarih">
        <Input
          name="date"
          type="date"
          defaultValue={state.values?.date ?? date}
          required
        />
      </Field>
      <Field label="Saat">
        <Input
          name="time"
          type="time"
          step={300}
          required
          defaultValue={state.values?.time}
        />
      </Field>
      <Field label="Müşteri adı">
        <Input name="name" required defaultValue={state.values?.name} />
      </Field>
      <Field label="Telefon">
        <Input
          name="phone"
          inputMode="tel"
          placeholder="05xx xxx xx xx"
          required
          defaultValue={state.values?.phone}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Not">
          <Input
            name="note"
            maxLength={300}
            defaultValue={state.values?.note}
          />
        </Field>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending || capable.length === 0}>
          {pending ? "Kaydediliyor…" : "Randevuyu ekle"}
        </Button>
        {state.error && <span className="text-sm text-bad">{state.error}</span>}
        {state.ok && <span className="text-sm text-good">{state.ok}</span>}
      </div>
    </form>
  );
}
