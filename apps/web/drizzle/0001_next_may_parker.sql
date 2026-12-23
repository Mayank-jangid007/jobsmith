CREATE TABLE "profile" (
	"userId" text PRIMARY KEY NOT NULL,
	"name" text,
	"headline" text,
	"email" text,
	"phone" text,
	"location" text,
	"yearsExperience" real,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"education" text,
	"targetRoles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preferredCities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"workMode" text,
	"expectedCtc" text,
	"availability" text,
	"workAuthorization" text,
	"resumeFileName" text,
	"resumeText" text,
	"createdAt" timestamp DEFAULT now(),
	"updatedAt" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;