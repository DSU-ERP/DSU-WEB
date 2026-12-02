import { test } from "node:test";
import assert from "node:assert/strict";
import { backendOrigin, isInternalHost } from "../src/shared/config/env";

test("plain HTTP to the backend is allowed in production only for internal hosts", () => {
  const env = process.env as Record<string, string | undefined>;
  const previous = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    for (const value of ["http://api:4000", "http://127.0.0.1:4000", "http://172.30.0.10:4000", "https://api.example.edu"])
      assert.equal(backendOrigin(value).href, new URL(value).href, value);
    for (const value of ["http://api.example.edu", "http://8.8.8.8:4000", "http://172.32.0.1", "http://user:pw@api:4000", "http://api:4000/v1"])
      assert.throws(() => backendOrigin(value), /DSU_BACKEND_URL/, value);
  } finally {
    env.NODE_ENV = previous;
  }
});

test("isInternalHost accepts Docker service names, loopback and private addresses only", () => {
  for (const host of ["api", "dsu-backend", "localhost", "[::1]", "127.0.0.1", "10.0.0.2", "172.16.5.4", "192.168.1.1"])
    assert.equal(isInternalHost(host), true, host);
  for (const host of ["api.example.edu", "8.8.8.8", "172.15.0.1", "172.32.0.1", "1234", "-api", "fd00::1"])
    assert.equal(isInternalHost(host), false, host);
});
