const CACHE_MS = 5 * 60_000;
const unavailable = { percentage: null, checkedAt: null };

let cachedUsage;

async function getUsage({ adminKey, projectId, budget, monthStart, monthEnd }) {
    const url = new URL("https://api.openai.com/v1/organization/costs");
    url.searchParams.set("start_time", String(monthStart / 1000));
    url.searchParams.set("end_time", String(monthEnd / 1000));
    url.searchParams.set("group_by", "project_id");
    url.searchParams.append("project_ids", projectId);

    let spend = 0;
    do {
        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${adminKey}` },
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error(`Costs API returned ${response.status}`);

        const page = await response.json();
        for (const bucket of page.data) {
            for (const cost of bucket.results) {
                if (cost.project_id !== projectId) continue;
                if (cost.amount.currency !== "usd" || !Number.isFinite(cost.amount.value)) {
                    throw new Error("Unexpected Costs API amount");
                }
                spend += cost.amount.value;
            }
        }

        if (!page.has_more) break;
        if (!page.next_page || page.next_page === url.searchParams.get("page")) {
            throw new Error("Costs API did not return a new cursor");
        }
        url.searchParams.set("page", page.next_page);
    } while (true);

    const percentage = spend >= budget ? 100 : Math.max(0, Math.floor((spend / budget) * 100));
    return { percentage, checkedAt: new Date().toISOString() };
}

export async function GET() {
    const adminKey = process.env.OPENAI_ADMIN_KEY;
    const projectId = process.env.GARDENVIZ_OPENAI_PROJECT_ID;
    const budget = Number(process.env.GARDENVIZ_MONTHLY_BUDGET_USD);
    const headers = { "Cache-Control": "no-store" };

    if (!adminKey || !projectId || !Number.isFinite(budget) || budget <= 0) {
        return Response.json(unavailable, { headers });
    }

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const monthStart = Date.UTC(year, month);
    const monthEnd = Date.UTC(year, month + 1);
    const cacheKey = JSON.stringify([projectId, budget, monthStart]);

    // Share the in-flight lookup as well as the result within this server instance.
    if (cachedUsage?.key !== cacheKey || cachedUsage.expiresAt <= now.getTime()) {
        cachedUsage = {
            key: cacheKey,
            expiresAt: now.getTime() + CACHE_MS,
            result: getUsage({ adminKey, projectId, budget, monthStart, monthEnd })
                .catch((error) => {
                    console.error("GardenViz usage lookup failed:", error.message);
                    return unavailable;
                }),
        };
    }

    return Response.json(await cachedUsage.result, { headers });
}
