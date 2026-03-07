import { Router } from "express";

import {
  EXCEPTION_TYPES,
  RESOLUTION_ACTIONS,
  ROLE_KEYS,
  SHIPMENT_STATUSES,
} from "@/domain/constants";
import {
  getDashboardSummary,
  getPartnersList,
  getRoleList,
  getUserList,
} from "@/services/shipment-service";

export function registerDashboardRoutes(router: Router) {
  router.get("/dashboard/summary", async (_req, res) => {
    const summary = await getDashboardSummary();
    res.json(summary);
  });

  router.get("/metadata", async (_req, res) => {
    const [partners, roles, users] = await Promise.all([
      getPartnersList(),
      getRoleList(),
      getUserList(),
    ]);

    res.json({
      partners,
      roles,
      users,
      shipmentStatuses: SHIPMENT_STATUSES,
      exceptionTypes: EXCEPTION_TYPES,
      resolutionActions: RESOLUTION_ACTIONS,
      roleKeys: ROLE_KEYS,
    });
  });
}
