export const demoIds = {
  roles: {
    operationsManager: "00000000-0000-0000-0000-000000000001",
    supportCoordinator: "00000000-0000-0000-0000-000000000002",
  },
  users: {
    operationsManager: "00000000-0000-0000-0000-000000000101",
    supportCoordinator: "00000000-0000-0000-0000-000000000102",
  },
  partners: {
    acmeExpress: "00000000-0000-0000-0000-000000000201",
    northstarFreight: "00000000-0000-0000-0000-000000000202",
  },
  shipments: {
    happyPath: "00000000-0000-0000-0000-000000000301",
    exceptionPath: "00000000-0000-0000-0000-000000000302",
  },
  exceptions: {
    deliveryFailed: "00000000-0000-0000-0000-000000000401",
  },
  webhooks: {
    deliveryFailed: "00000000-0000-0000-0000-000000000501",
  },
  jobRuns: {
    failedRetry: "00000000-0000-0000-0000-000000000601",
  },
} as const;
