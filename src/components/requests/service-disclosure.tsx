"use client";
import type {Locale} from "@/config/locales";
import type {RequestKind,RequestPayload} from "@/lib/service-requests/model";
import {RequestDisclosure} from "./request-disclosure";
import {ServiceRequestForm} from "./service-request-form";
export function ServiceDisclosure({locale,kind="maintenance",mode="workshop",label,id}:{locale:Locale;kind?:RequestKind;mode?:RequestPayload["mode"];label?:string;id?:string}){
 return <RequestDisclosure locale={locale} label={label} id={id} barePanel><ServiceRequestForm locale={locale} initialKind={kind} initialMode={mode}/></RequestDisclosure>;
}
