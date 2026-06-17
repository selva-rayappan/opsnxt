import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          strict: true,
          noUncheckedIndexedAccess: true,
          moduleResolution: "node",
          esModuleInterop: true,
          paths: {
            "@/*": ["src/*"],
          },
        },
      },
    ],
  },
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
};

export default config;
