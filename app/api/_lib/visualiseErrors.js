const billingCodes = new Set([
    "credit_balance_exhausted",
    "organization_spend_limit_exceeded",
    "project_spend_limit_exceeded",
    "api_key_spend_limit_exceeded",
    "organization_usage_limit_exceeded",
    "insufficient_quota",
]);

/**
 * Check the error and return a user-friendly message if it's a known issue.
 * Otherwise, return null to indicate that the error should be handled normally.
 * 
 * @param {*} error 
 * @returns 
 */
export function visualiseErrorMessage(error) {
    // if (billingCodes.has(error?.code) || error?.type === "insufficient_quota") {
    //     return "Transformations are temporarily unavailable.";
    // }

    // if (error?.status === 429 || ["rate_limit_exceeded", "rate_limit_error", "slow_down"].includes(error?.code)) {
    //     return "Busy right now. Please try again shortly.";
    // }

    return error?.message || null;
}

/**
 * Check the error and return a user-friendly error response and a status code if it's a known issue. 
 * @param {*} error 
 * @returns 
 */
export function visualiseErrorResponse(error) {
    // const message = visualiseErrorMessage(error);
    const message = error;
    return message ? new Response(message, { status: 429 }) : null;
}
