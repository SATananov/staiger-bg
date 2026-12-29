import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { stripTypeScriptTypes } from "node:module";

const read = p => fs.readFileSync(path.resolve(p), "utf8");
const clean = s => stripTypeScriptTypes(s, {mode:"strip"})
  .replace(/^import .*?;\s*$/gm, "")
  .replace(/^export (?=(async )?function )/gm, "");

const permissions = new Function(
  clean(read("src/lib/admin/permissions.ts")) +
  "\nreturn {normalizeStaffRoles,canPerformAdminOperation};"
)();

let state = {};
const client = {
  auth: {
    getUser: async () => ({
      data: {user: state.anonymous ? null : {id:"test",email:"test@example.invalid"}},
      error: null
    }),
    mfa: {
      getAuthenticatorAssuranceLevel: async () => ({
        data: {currentLevel:state.aal || "aal2"}, error:null
      })
    }
  },
  rpc: async name => {
    if(name === "phase06_current_staff_roles")
      return {data:state.roles || ["employee"], error:null};
    if(name === "staff_photo_only_current")
      return state.modeError
        ? {data:null,error:{message:"unavailable"}}
        : {data:!!state.photo,error:null};
    throw Error("Unexpected RPC: " + name);
  }
};

const access = new Function(
  "redirect","headers","createSupabaseServerClient",
  "canPerformAdminOperation","normalizeStaffRoles",
  clean(read("src/lib/admin/access.ts")) +
  "\nreturn {getStaffAccess,requireRequestAccess};"
)(
  p => { throw Error("REDIRECT " + p); },
  async () => ({get:()=>state.path || ""}),
  async () => client,
  permissions.canPerformAdminOperation,
  permissions.normalizeStaffRoles
);

let failures = 0;
async function test(name, setup, fn) {
  state = setup;
  try {
    await fn();
    console.log("PASS", name);
  } catch(e) {
    failures++;
    console.log("FAIL", name, e.message);
  }
}

(async () => {
  const intake = "/admin/workspace/photo-intake";

  await test("Photo intake allowed", {photo:true,path:intake},
    async()=>assert.equal((await access.getStaffAccess()).ok,true));

  for(const p of [
    "/admin/staff",
    "/admin/workspace/machines",
    "/api/admin/work-summary",
    intake + "/review/test"
  ]) {
    await test("Deny " + p, {photo:true,path:p},
      async()=>assert.equal((await access.getStaffAccess()).ok,false));
  }

  await test("Publishing denied", {photo:true,path:intake,roles:["admin"]},
    async()=>assert.equal((await access.getStaffAccess("content:publish")).ok,false));

  await test("Anonymous denied", {anonymous:true,path:intake},
    async()=>assert.equal((await access.requireRequestAccess("presence:touch")).status,401));

  await test("Mode lookup failure denied", {modeError:true,path:intake},
    async()=>assert.equal((await access.getStaffAccess()).ok,false));

  await test("MFA required", {aal:"aal1",roles:["admin"]},
    async()=>assert.equal((await access.requireRequestAccess("content:draft")).status,403));

  await test("Admin allowed", {roles:["admin"]},
    async()=>assert.equal((await access.requireRequestAccess("content:draft")).ok,true));

  console.log("Failures:", failures);
  process.exitCode = failures ? 1 : 0;
})().catch(e=>{console.error(e);process.exitCode=1;});
