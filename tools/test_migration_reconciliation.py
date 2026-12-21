import copy
import json
from pathlib import Path
import unittest

from check_migration_integrity import (
    canonical_digest, load_reconciliation, validate_against_previous,
    validate_with_reconciliation, sha256_file
)

ROOT = Path(__file__).resolve().parents[1]

class ReconciliationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest, errors = load_reconciliation(ROOT)
        if errors:
            raise AssertionError(errors)
        cls.after = json.loads((ROOT / 'supabase/migration-baseline.json').read_text())
        tip = max(x['version'] for x in cls.manifest['restored'])
        # The reviewed Cloud tip may already have existed in the old baseline.
        tip = max(tip, '20261221001136')
        historical = [r for r in cls.after['migrations'] if r['version'] <= tip]
        cls.after = dict(cls.after, migrations=historical, migration_count=len(historical), latest_version=historical[-1]['version'])
        common = [r for r in cls.after['migrations'] if r['version'] not in {x['version'] for x in cls.manifest['restored']}]
        rows = sorted(common + cls.manifest['archives'], key=lambda r: r['version'])
        cls.before = dict(cls.after, migrations=rows, migration_count=len(rows), latest_version=rows[-1]['version'])
    def test_exact_transition_permitted(self):
        self.assertEqual(canonical_digest(self.before), self.manifest['before_sha256'])
        self.assertEqual(validate_with_reconciliation(self.after,self.before,self.manifest), [])
        self.assertEqual(len(validate_against_previous(self.after,self.before)),101)
    def test_archive_unchanged(self):
        self.assertEqual(len(self.manifest['archives']),36)
        for r in self.manifest['archives']:
            p=ROOT/'supabase/migration-history/archive'/(r['filename']+'.txt')
            self.assertEqual(sha256_file(p),r['sha256'])
    def test_changed_baseline_is_not_permitted(self):
        for key in ('name','sha256'):
            after=copy.deepcopy(self.after)
            after['migrations'][0][key]='changed'
            self.assertTrue(validate_with_reconciliation(after,self.before,self.manifest))
    def test_exception_does_not_apply_to_other_base(self):
        previous=copy.deepcopy(self.before)
        previous['migrations'][0]['sha256']='changed'
        self.assertTrue(validate_with_reconciliation(self.after,previous,self.manifest))
    def test_future_append_only(self):
        after=copy.deepcopy(self.after)
        after['migrations'].append(dict(version='20261221021749',name='admin_community_ncd_followup_v238',filename='20261221021749_admin_community_ncd_followup_v238.sql',sha256='fixture'))
        self.assertEqual(validate_with_reconciliation(after,self.after,self.manifest), [])
        after['migrations'].pop(0)
        self.assertTrue(validate_with_reconciliation(after,self.after,self.manifest))

if __name__=='__main__': unittest.main()
