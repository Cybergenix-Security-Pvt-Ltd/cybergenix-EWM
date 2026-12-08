import "./config.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { getMongoUri } from "./config.js";
import { User, Department, Project, Task, CompanySettings } from "./models.js";

async function seed() {
  await mongoose.connect(getMongoUri());
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD before seeding");
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({
      employeeId: "CX-0001",
      name: process.env.SUPER_ADMIN_NAME || "Super Administrator",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "SUPER_ADMIN",
      accountStatus: "ACTIVE",
      active: true,
      mustChangePassword: true
    });
  }

  const engineering = await Department.findOneAndUpdate(
    { name: "Engineering" },
    { $setOnInsert: { name: "Engineering", description: "Software and infrastructure" } },
    { upsert: true, new: true }
  );
  await CompanySettings.findOneAndUpdate({ key: "workingDays" }, { $set: { value: [1, 2, 3, 4, 5] } }, { upsert: true });
  await CompanySettings.findOneAndUpdate({ key: "reportingDeadline" }, { $set: { value: "21:00" } }, { upsert: true });
  await CompanySettings.findOneAndUpdate({ key: "workLocation" }, { $setOnInsert: { value: "WORK_FROM_HOME" } }, { upsert: true });
  console.log(`Seed complete: ${admin.email}`);
  await mongoose.disconnect();
}

seed().catch(error => {
  console.error(error);
  process.exit(1);
});
