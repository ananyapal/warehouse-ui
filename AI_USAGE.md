# AI Usage

## Tools and approach

I used ChatGPT as a development assistant during the assessment to support technical research, implementation, debugging and documentation.

I followed an incremental development approach, starting with the database design and backend workflows before integrating the frontend. AI was used to explore implementation alternatives, clarify framework behaviour and generate or refine code based on the application requirements.

## Areas of assistance

- **Design:** Evaluating database relationships, authentication approaches, access control and transaction handling.
- **Implementation:** Assistance with Django REST Framework, React and TypeScript implementation patterns, code generation and configuration.
- **Debugging:** Investigating error messages, identifying configuration issues and resolving integration problems.
- **Testing:** Developing Playwright scenarios for the main workflows and role-based access restrictions.
- **Documentation:** Reviewing technical explanations and documenting implementation decisions and limitations.

## Verification and technical ownership

I integrated the code into the local development environment and verified functionality throughout implementation rather than relying solely on generated output.

Verification included:

- Running database migrations and checking Django configuration.
- Testing API responses, authentication and role-based permissions using PowerShell.
- Verifying user creation, role changes, password resets and account deactivation.
- Building the React application and inspecting its behaviour in the browser.
- Running Playwright tests against the integrated frontend, backend and database.

## Corrections and findings

During development, several integration and configuration issues required investigation. These included missing Django imports, environment variable handling, and Playwright configuration and navigation errors.

The initial Playwright execution failed because the browser could not resolve relative navigation URLs. After correcting the configuration and navigation logic, all three end-to-end tests passed in two consecutive executions.

## Remaining limitations

The implemented tests provide coverage of the primary application workflows but do not exhaustively verify security, concurrency or mobile layout behaviour.

The frontend could also benefit from further component decomposition as the application grows. These limitations and other engineering trade-offs are documented in `DESIGN.md`.