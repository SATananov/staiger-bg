import test from "node:test";
import assert from "node:assert/strict";
import {parseServiceRequest,requestNumber} from "../../src/lib/service-requests/model.ts";

const valid={
 kind:"maintenance",ownership:"rented",mode:"mobile",model:"Genie GS",code:"",
 description:"Профилактика на обекта",name:"Клиент",phone:"+359 888 123456",
 email:"",replyLanguage:"bg",city:"Кърджали",address:"Обект 1",date:"2027-01-15"
};
test("accepts a mobile request with one contact method",()=>{
 assert.equal(parseServiceRequest(valid)?.kind,"maintenance");
});
test("rejects missing contact, location and unknown options",()=>{
 assert.equal(parseServiceRequest({...valid,phone:"",email:""}),null);
 assert.equal(parseServiceRequest({...valid,city:""}),null);
 assert.equal(parseServiceRequest({...valid,kind:"unknown"}),null);
});
test("rejects invalid email and oversized descriptions",()=>{
 assert.equal(parseServiceRequest({...valid,email:"invalid"}),null);
 assert.equal(parseServiceRequest({...valid,description:"x".repeat(4001)}),null);
});
test("formats request references",()=>assert.equal(requestNumber(12),"SRQ-000012"));

test("rejects impossible dates and missing reply language",()=>{
 assert.equal(parseServiceRequest({...valid,date:"2027-02-31"}),null);
 assert.ok(parseServiceRequest({...valid,date:"2028-02-29"}));
 assert.equal(parseServiceRequest({...valid,replyLanguage:""}),null);
});
