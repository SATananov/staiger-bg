import {NextResponse} from "next/server";
import {parseStaffLocale,STAFF_LOCALE_COOKIE} from "@/lib/admin/staff-locale";

export async function POST(request:Request) {
  // A preference cookie only. Reject cross-origin browser requests.
  const origin=request.headers.get("origin");
  const host=request.headers.get("host");
  if(request.headers.get("sec-fetch-site")==="cross-site")return new NextResponse(null,{status:403});
  if(origin) {
    try {if(new URL(origin).host!==host)return new NextResponse(null,{status:403});}
    catch {return new NextResponse(null,{status:403});}
  }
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
