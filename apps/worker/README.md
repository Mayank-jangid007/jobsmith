# Jobsmith worker

This TypeScript worker fetches jobs through source connectors, deduplicates
postings and checks location and experience using job descriptions. Return
filter counts and the matched and missing skills for each recommendation.
