ALTER TABLE "clinics" ADD COLUMN "kind" varchar(20) DEFAULT 'clinic' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "district" varchar(80) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "phone" varchar(20) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "clinics" ADD COLUMN "hours" varchar(60) DEFAULT 'Дс–Жм 08:00–20:00' NOT NULL;