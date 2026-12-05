"use client";

import { useActionState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { login, type ActionState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    login,
    {},
  );
  return (
    <Card>
      <form action={action} className="grid gap-4">
        <Field label="Salon adresi" hint="Randevu linkinizdeki ad, örn. demo">
          <Input
            name="slug"
            required
            autoComplete="username"
            defaultValue={state.values?.slug}
          />
        </Field>
        <Field label="Şifre">
          <Input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </Field>
        {state.error && <p className="text-sm text-bad">{state.error}</p>}
        <Button type="submit" disabled={pending}>
          {pending ? "Giriş yapılıyor…" : "Giriş yap"}
        </Button>
      </form>
    </Card>
  );
}
