import type {CompanyV33} from "./company-v33-model.ts";

export const ORIGINAL_COMPANY_LOGO="/images/brand/logo-master.svg";
export type CompanyContactDefaults=Pick<CompanyV33,"companyName"|"email"|"phone"|"website">;

/** Suggest existing public business contacts only until the first explicit save.
 * Once the record exists, empty and custom values are intentional.
 * Legal identifiers and addresses are never inferred from public brand copy.
 */
export function companyFormValues(company:CompanyV33,defaults:CompanyContactDefaults):CompanyV33{
  if(company.version!==0)return company;
  return {...company,
    companyName:company.companyName||defaults.companyName,
    email:company.email||defaults.email,
    phone:company.phone||defaults.phone,
    website:company.website||defaults.website};
}
export function effectiveCompanyLogo(company:Pick<CompanyV33,"logoBase64">):string{
  return company.logoBase64?`data:image/webp;base64,${company.logoBase64}`:ORIGINAL_COMPANY_LOGO;
}
