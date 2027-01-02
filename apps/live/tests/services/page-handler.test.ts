/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: { API_BASE_URL: "http://api" } }));

import { APIService } from "@/services/api.service";
import { getPageService } from "@/services/page/handler";
import type { HocusPocusServerContext, TDocumentTypes } from "@/types";

const context = { workspaceSlug: "ws", projectId: "p", cookie: "session=abc" } as HocusPocusServerContext;

describe("getPageService", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each<[TDocumentTypes, string]>([
    ["project_page", "/api/workspaces/ws/projects/p/pages/1/"],
    ["workspace_page", "/api/workspaces/ws/pages/1/"],
  ])("reads a %s from its own route", async (type, path) => {
    const get = vi.spyOn(APIService.prototype, "get").mockResolvedValue({ data: {} } as never);
    await getPageService(type, context).fetchDetails("1");
    expect(get).toHaveBeenCalledWith(path, expect.anything());
  });

  it("needs a project for a project page only", () => {
    const wiki = { ...context, projectId: null };
    expect(() => getPageService("project_page", wiki)).toThrow();
    expect(() => getPageService("workspace_page", wiki)).not.toThrow();
  });
});
