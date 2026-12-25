CREATE UNIQUE INDEX unique_membership ON segment_memberships(workspace,segment,customer);
--> statement-breakpoint
CREATE UNIQUE INDEX unique_outcome ON experiment_outcomes(workspace,experiment,"order");
--> statement-breakpoint
CREATE UNIQUE INDEX unique_workflow_version ON workflow_versions(workspace,workflow,version);
--> statement-breakpoint
CREATE UNIQUE INDEX unique_enrollment ON workflow_enrollments(workspace,workflow,version,customer);
--> statement-breakpoint
CREATE INDEX rate_limit_history ON audit_logs(actor,action,at);
