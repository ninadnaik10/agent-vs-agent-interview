# Maya Chen

Backend Engineer, Portland, OR  
maya.chen@example.com

## Summary

Backend engineer with four years of experience building Python APIs and data-heavy services for logistics and commerce products. Comfortable owning features from design through rollout. Enjoys turning ambiguous operational problems into small, measurable improvements.

## Experience

### Backend Engineer, Parcelworks
*March 2023 to present*

- Built a FastAPI order-status service used by support and customers, serving about 2 million requests per day.
- Reduced order lookup p95 latency from 480ms to 210ms by removing N+1 queries and adding PostgreSQL indexes.
- Designed REST endpoints, database migrations, pytest integration tests, and staged rollouts with feature flags.
- Diagnosed a webhook backlog caused by aggressive retries, capped concurrent retries, and added queue-lag alerts in Grafana.
- Wrote the incident review and coordinated customer updates with support and product.
- Deployed services with Docker and GitHub Actions to a platform managed by the infrastructure team.

### Software Engineer, Alder Commerce
*July 2021 to February 2023*

- Developed Python and Django endpoints for inventory synchronization across three warehouse systems.
- Improved a slow inventory report using PostgreSQL query plans, a composite index, and cursor pagination.
- Added scheduled jobs with Celery and Redis, including idempotent retries and dead-letter handling.
- Paired with a frontend engineer on an internal returns dashboard used by roughly 40 support staff.
- Participated in an on-call rotation shared across six engineers.

## Projects

### Route Notes

- Built a small Flask and PostgreSQL app for cyclists to save route annotations. The map import pipeline was optimized significantly before launch.

## Skills

Python, FastAPI, Django, Flask, PostgreSQL, Redis, Celery, Docker, GitHub Actions, pytest, REST, Grafana

**Exploring:** Kubernetes, Go, event-driven architecture

## Education

B.S. in Computer Science, University of Oregon, 2021
