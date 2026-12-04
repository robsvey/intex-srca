"""Check the live schema or apply production migrations through the existing Sydney Beanstalk instance."""
import argparse
import base64
import json
from pathlib import Path
import subprocess
import time

REGION = 'ap-southeast-2'
ACCOUNT = '243530875466'
ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('operation', choices=['check','apply','apply-007','apply-008','apply-009','apply-010','apply-011'])
parser.add_argument('--profile', default='intex-srca')
args = parser.parse_args()

def aws(*command):
    output = subprocess.check_output(['aws', *command, '--profile', args.profile, '--region', REGION, '--output','json','--no-cli-pager'], text=True)
    return json.loads(output)

if aws('sts','get-caller-identity')['Account'] != ACCOUNT:
    raise SystemExit('Select the Ready Set Build project before running this command.')
env = aws('elasticbeanstalk','describe-environments','--environment-names','srca-prod')['Environments'][0]
if env['ApplicationName'] != 'srca' or (args.operation != 'check' and env['Status'] != 'Ready'):
    raise SystemExit('Wait for srca-prod to be Ready.')
instances = aws('elasticbeanstalk','describe-environment-resources','--environment-name','srca-prod')['EnvironmentResources']['Instances']
database = aws('rds','describe-db-instances','--db-instance-identifier','srca-db')['DBInstances'][0]
if database['PubliclyAccessible'] or not database['StorageEncrypted'] or database['DBInstanceStatus'] != 'available':
    raise SystemExit('Unexpected RDS configuration.')
host = database['Endpoint']['Address']
if not host.endswith('.ap-southeast-2.rds.amazonaws.com'):
    raise SystemExit('Unexpected database endpoint.')
# Secrets are resolved only on the managed instance. SSM output contains schema observations.
setup = """set -eu
umask 077
tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT
export AWS_REGION=ap-southeast-2 AWS_DEFAULT_REGION=ap-southeast-2 PGDATABASE=srca PGPORT=5432 PGCONNECT_TIMEOUT=8
export PGSSLMODE=verify-full
export PGSSLROOTCERT="$tmpdir/ca.pem"
command -v psql >/dev/null
"""
def embedded(data):
    return base64.b64encode(data).decode('ascii')
setup += "export PGHOST='"+host+"'\n"
setup += "echo '"+embedded((ROOT/'infra/sydney-rds-ca.pem').read_bytes())+"' | base64 -d > \"$PGSSLROOTCERT\"\n"
read_role = """export PGUSER=$(aws secretsmanager get-secret-value --secret-id srca/db/app-username --query SecretString --output text)
export PGPASSWORD=$(aws secretsmanager get-secret-value --secret-id srca/db/app-password --query SecretString --output text)
export PGOPTIONS='-c default_transaction_read_only=on'
"""
query = """psql -X -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT 'base_schema=' || (to_regclass('public.field_entry') IS NOT NULL);
SELECT 'release_table=' || (to_regclass('public.srca_release') IS NOT NULL);
SELECT 'field_columns=' || string_agg(column_name,',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name='field_entry' AND table_schema='public';
SELECT 'staff_columns=' || string_agg(column_name,',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name='staff' AND table_schema='public';
SELECT 'tables=' || string_agg(table_name,',' ORDER BY table_name) FROM information_schema.tables WHERE table_schema='public';
SELECT 'lookup_pillars=' || count(*) FROM pillar;
SELECT 'active_monitored_address_check_required=' || count(*) FROM staff WHERE is_active AND password_hash LIKE '$2%';
SELECT 'active_reserved_example_addresses=' || count(*) FROM staff WHERE is_active AND password_hash LIKE '$2%'
  AND lower(email) ~ '(@|[.])(example[.](org|com|net)|example|invalid|test|localhost)$';
SELECT 'active_enrolled_authenticators=' || count(*) FROM staff WHERE is_active AND password_hash LIKE '$2%' AND mfa_secret IS NOT NULL;
SQL
"""
if args.operation == 'check':
    commands = setup + read_role + query + """if [ "$(psql -XAtc "SELECT to_regclass('public.srca_release') IS NOT NULL")" = 't' ]; then
  psql -XAtc "SELECT 'release=' || version FROM srca_release"
  psql -XAtc "SELECT 'runtime_table_grants=' || bool_and(has_table_privilege(current_user,name,'SELECT,INSERT,UPDATE')) FROM unnest(ARRAY['staff','inquiry','photo','field_entry','team_annotation','mail_outbox','field_upload_part']) name"
fi
if [ "$(psql -XAtc "SELECT to_regclass('public.editorial_revision') IS NOT NULL")" = 't' ]; then
  psql -XAtc "SELECT 'office_tables_writable=' || bool_and(has_table_privilege(current_user,name,'INSERT') AND has_table_privilege(current_user,name,'SELECT')) FROM unnest(ARRAY['editorial_revision','editorial_signature','contact_preference_event','triage_review','milestone_plan','public_directory_item','staff_email_challenge','contact_email_change']) name"
  psql -XAtc "SELECT 'audit_immutable=' || NOT bool_or(has_table_privilege(current_user,name,'UPDATE') OR has_table_privilege(current_user,name,'DELETE')) FROM unnest(ARRAY['audit_log','editorial_revision','editorial_signature','contact_preference_event','triage_review']) name"
fi
aws secretsmanager get-secret-value --secret-id srca/app/session-secret --query SecretString --output text | python3 -c 'import sys; print("Session key sufficient:",len(sys.stdin.read().strip())>=32)'
"""
else:
    backups = aws('rds','describe-db-snapshots','--db-instance-identifier','srca-db','--snapshot-type','automated')['DBSnapshots']
    if not any(s['Status']=='available' for s in backups):
        raise SystemExit('No available automated RDS backup.')
    release = {'apply':'004_production','apply-007':'007_office_workflows','apply-008':'008_audit_permissions','apply-009':'009_teammate_access','apply-010':'010_milestone_feedback','apply-011':'011_receipt_evidence'}[args.operation]
    sql = (ROOT/'db/migrations'/(release+'.sql')).read_bytes()
    commands = setup + """aws secretsmanager get-secret-value --secret-id srca/db/master --query SecretString --output text > "$tmpdir/master.json"
export PGUSER=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["username"])' "$tmpdir/master.json")
export PGPASSWORD=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["password"])' "$tmpdir/master.json")
rm "$tmpdir/master.json"
export PGOPTIONS='-c lock_timeout=5s -c statement_timeout=60s'
"""
    if args.operation != 'apply':
        predecessor = {'apply-007':'005_field_capture', 'apply-008':'007_office_workflows', 'apply-009':'008_audit_permissions', 'apply-010':'009_teammate_access', 'apply-011':'010_milestone_feedback'}[args.operation]
        commands += f"""psql -XAtc "SELECT version FROM srca_release WHERE version='{predecessor}'" | grep -Fx {predecessor}
test "$PGUSER" = srca_admin
"""
    commands += f"""if [ "$(psql -XAtc "SELECT to_regclass('public.srca_release') IS NOT NULL")" = 't' ] && [ "$(psql -XAtc "SELECT EXISTS(SELECT 1 FROM srca_release WHERE version='{release}')")" = 't' ]; then
  echo 'Already applied {release}'
  exit 0
fi
"""
    commands += "echo '"+embedded(sql)+"' | base64 -d > \"$tmpdir/release.sql\"\n"
    commands += f"""psql -X -v ON_ERROR_STOP=1 -q -f "$tmpdir/release.sql"
psql -XAtc "SELECT version FROM srca_release WHERE version='{release}'"
"""
response = aws('ssm','send-command','--instance-ids',instances[0]['Id'],'--document-name','AWS-RunShellScript','--comment','SRCA production database '+args.operation,'--parameters',json.dumps({'commands':[commands]}))
identifier = response['Command']['CommandId']
for _ in range(65):
    time.sleep(2)
    result = aws('ssm','list-command-invocations','--command-id',identifier,'--details')['CommandInvocations']
    if result and result[0]['Status'] not in ('Pending','InProgress','Delayed'):
        invocation = result[0]
        for item in invocation.get('CommandPlugins',[]):
            print(item.get('Output','').strip())
        if invocation['Status'] != 'Success':
            raise SystemExit('Database operation '+invocation['Status'])
        break
else:
    raise SystemExit('SSM is still running. Check invocation '+identifier)
