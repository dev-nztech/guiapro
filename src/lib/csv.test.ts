import { test } from "node:test"; import assert from "node:assert/strict"; import { lerCsv } from "./csv";
test("csv", () => {
  assert.deepEqual(lerCsv('﻿a;b;c\r\n1;"x;y";"di""z"\r\n\r\n2;;3\n'), [["a","b","c"],["1","x;y",'di"z'],["2","","3"]]);
  assert.deepEqual(lerCsv("a,b\n1,2"), [["a","b"],["1","2"]]);
  assert.deepEqual(lerCsv('a;b\n"linha\nquebrada";2'), [["a","b"],["linha\nquebrada","2"]]);
});
