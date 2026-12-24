import type {Locale} from "@/config/locales";
import type {PageSlug,PageText} from "@/lib/site-content/model";
import {getDictionary} from "@/lib/i18n";
import {Breadcrumbs,Container} from "@/components/shared/ui";
import {ShowcasePage} from "./showcase-page";
import {isShowcasePage} from "@/lib/site-content/showcase";
import {IndustrialService} from "../service/industrial-service";
import {CompanyAbout} from "../company/company-about";

export function SiteContentPage({locale,slug,content}:{locale:Locale;slug:PageSlug;content:PageText}) {
 const t=getDictionary(locale);
 return <main id="main-content" className="page"><Container>
  <Breadcrumbs locale={locale} items={[{label:t.nav[slug]}]}/>
  {slug==="service"?<IndustrialService locale={locale} content={content}/>:isShowcasePage(slug)?<ShowcasePage locale={locale} page={slug} content={content}/>:<CompanyAbout locale={locale} content={content}/>}
 </Container></main>;
}
