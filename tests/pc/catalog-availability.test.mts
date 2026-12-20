import test from "node:test";
import assert from "node:assert/strict";
import {parseAvailability,matchesAvailability} from "../../src/services/catalog-availability.ts";
test("valid statuses and invalid query values",()=>{
 assert.equal(parseAvailability("repair"),"repair");
 assert.equal(parseAvailability(["rented"]),"");
 assert.equal(parseAvailability("anything"),"");
});
test("only confirmed public status matches availability",()=>{
 assert.equal(matchesAvailability(undefined,"available"),false);
 assert.equal(matchesAvailability(undefined,"unknown"),true);
 assert.equal(matchesAvailability({status:"planned",ends_on:null},"unknown"),true);
 assert.equal(matchesAvailability({status:"rented",ends_on:"2026-12-23"},"rented"),true);
 assert.equal(matchesAvailability({status:"sold",ends_on:null},"available"),false);
});
