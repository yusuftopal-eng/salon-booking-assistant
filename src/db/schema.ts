import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Weekly working hours: weekday (0 = Sunday … 6 = Saturday) → list of ["HH:mm", "HH:mm"] ranges. */
export type WeeklyHours = Record<string, [string, string][]>;

export const appointmentStatus = pgEnum("appointment_status", [
  "requested",
  "confirmed",
  "cancelled",
  "no_show",
  "completed",
]);

export const appointmentSource = pgEnum("appointment_source", [
  "web",
  "chat",
  "phone",
  "instagram",
  "whatsapp",
]);

export const salons = pgTable("salons", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  address: text("address"),
  timezone: text("timezone").notNull().default("Europe/Istanbul"),
  /** Free-text knowledge the assistant may use (FAQ, campaigns, preparation notes). */
  knowledge: text("knowledge").notNull().default(""),
  openingHours: jsonb("opening_hours").$type<WeeklyHours>().notNull(),
  slotStepMin: integer("slot_step_min").notNull().default(15),
  bookingWindowDays: integer("booking_window_days").notNull().default(30),
  leadTimeMin: integer("lead_time_min").notNull().default(60),
  autoConfirm: boolean("auto_confirm").notNull().default(false),
  passwordHash: text("password_hash").notNull(),
  icsToken: text("ics_token").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const resources = pgTable("resources", {
  id: uuid("id").primaryKey().defaultRandom(),
  salonId: uuid("salon_id")
    .notNull()
    .references(() => salons.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  capacity: integer("capacity").notNull().default(1),
});

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    durationMin: integer("duration_min").notNull(),
    bufferMin: integer("buffer_min").notNull().default(0),
    priceTry: integer("price_try").notNull(),
    resourceId: uuid("resource_id").references(() => resources.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("services_salon_idx").on(t.salonId)],
);

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    weeklyHours: jsonb("weekly_hours").$type<WeeklyHours>().notNull(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("staff_salon_idx").on(t.salonId)],
);

export const staffServices = pgTable(
  "staff_services",
  {
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.serviceId] })],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("customers_salon_phone_uq").on(t.salonId, t.phone)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    /** End of the service itself. */
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** End of the service plus its preparation buffer; used for overlap checks. */
    busyUntil: timestamp("busy_until", { withTimezone: true }).notNull(),
    status: appointmentStatus("status").notNull().default("requested"),
    source: appointmentSource("source").notNull().default("web"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("appointments_salon_start_idx").on(t.salonId, t.startsAt),
    index("appointments_staff_start_idx").on(t.staffId, t.startsAt),
  ],
);

/** Monthly counter of assistant replies per salon, used for the usage quota. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // "YYYY-MM"
    replies: integer("replies").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.salonId, t.month] })],
);

export const salonsRelations = relations(salons, ({ many }) => ({
  services: many(services),
  staff: many(staff),
  resources: many(resources),
  appointments: many(appointments),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  salon: one(salons, { fields: [services.salonId], references: [salons.id] }),
  resource: one(resources, { fields: [services.resourceId], references: [resources.id] }),
  staffServices: many(staffServices),
}));

export const staffRelations = relations(staff, ({ one, many }) => ({
  salon: one(salons, { fields: [staff.salonId], references: [salons.id] }),
  staffServices: many(staffServices),
}));

export const staffServicesRelations = relations(staffServices, ({ one }) => ({
  staff: one(staff, { fields: [staffServices.staffId], references: [staff.id] }),
  service: one(services, { fields: [staffServices.serviceId], references: [services.id] }),
}));

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  salon: one(salons, { fields: [appointments.salonId], references: [salons.id] }),
  customer: one(customers, { fields: [appointments.customerId], references: [customers.id] }),
  service: one(services, { fields: [appointments.serviceId], references: [services.id] }),
  staff: one(staff, { fields: [appointments.staffId], references: [staff.id] }),
}));
