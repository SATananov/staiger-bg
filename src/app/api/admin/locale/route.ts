import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {NextResponse} from "next/server";
import {parseStaffLocale,STAFF_LOCALE_COOKIE} from "@/lib/admin/staff-locale";

export async function POST(request:Request) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

  let body:unknown;
  try {body=await request.json();} catch {return new NextResponse(null,{status:400});}
  const locale=parseStaffLocale(body&&typeof body==="object"&&"locale" in body?body.locale:null);
  if(!locale)return new NextResponse(null,{status:400});
  const response=NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  response.cookies.set(STAFF_LOCALE_COOKIE,locale,{
    path:"/",httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:60*60*24*365
  });
  return response;
}
