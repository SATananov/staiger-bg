import {getStaffAccess} from "@/lib/admin/access";
import {extendedPostalSuggestions} from "@/lib/admin/extended-postal-server";
import {hasExtendedPostalCountry} from "@/lib/admin/postal-country-codes";
export async function GET(request:Request){
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)return Response.json({error:"forbidden"},{status:403});
 const params=new URL(request.url).searchParams;
 const country=params.get("country")??"";
 const city=(params.get("city")??"").slice(0,100),region=(params.get("region")??"").slice(0,100),postal=(params.get("postal")??"").slice(0,20);
 if(!hasExtendedPostalCountry(country))return Response.json({error:"country"},{status:400});
 const suggestions=await extendedPostalSuggestions(country,city,region,postal);
 return Response.json(suggestions,{headers:{"Cache-Control":"private, no-store"}});
}
