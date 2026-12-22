/** Cache tags for portfolio reads. Saves, publishes and moderation revalidate them. */
export const PORTFOLIO_TAG = "content:portfolios";
export const portfolioTag = (username: string) => `portfolio:${username}`;
