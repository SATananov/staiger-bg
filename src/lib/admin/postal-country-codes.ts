export const extendedPostalCountries=["AT", "BE", "CH", "CZ", "DE", "ES", "FR", "HR", "HU", "IT", "MK", "PL", "RO", "SI", "SK", "TR", "US"] as const;
export function hasExtendedPostalCountry(code:string):boolean{return (extendedPostalCountries as readonly string[]).includes(code);}
