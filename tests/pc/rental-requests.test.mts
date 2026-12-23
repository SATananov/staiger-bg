import test from "node:test";
import assert from "node:assert/strict";
import {parseRentalRequest,validDay,rentalReference} from "../../src/lib/rental-requests/model.ts";
const sample={listingId:"11111111-1111-4111-8111-111111111111",start:"2027-01-06",end:"2027-01-08",name:"Иван",phone:"+359888123456",email:"",city:"София",address:"",transport:false,operator:false,notes:"",locale:"bg"};
test("valid request and reference",()=>{assert.ok(parseRentalRequest(sample));assert.equal(rentalReference(3),"RRQ-000003");});
test("invalid dates and reversed periods",()=>{assert.equal(validDay("2027-02-29"),false);assert.equal(parseRentalRequest({...sample,end:"2027-01-05"}),null);});
test("transport needs address and contact",()=>{assert.equal(parseRentalRequest({...sample,transport:true}),null);assert.ok(parseRentalRequest({...sample,transport:true,address:"Обект 1"}));assert.equal(parseRentalRequest({...sample,phone:""}),null);});
test("reject malformed listing and contact",()=>{assert.equal(parseRentalRequest({...sample,listingId:"bad"}),null);assert.equal(parseRentalRequest({...sample,email:"bad"}),null);});
test("country is preserved and bounded",()=>{
 assert.equal(parseRentalRequest({...sample,country:"BG"})?.country,"BG");
 assert.equal(parseRentalRequest({...sample,country:"x".repeat(101)}),null);
});
