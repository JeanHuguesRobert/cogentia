#!/usr/bin/env python3
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import uuid

spec=importlib.util.spec_from_file_location('campaigns',Path(__file__).with_name('render-campaigns.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Campaigns(unittest.TestCase):
    def test_two_books_share_same_campaign_without_copying_missions(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); a=root/'projects/a'; b=root/'projects/b'
            for p in (a,b):
                (p/'projections').mkdir(parents=True);(p/'site').mkdir()
                (p/'projections/campaigns.template.html').write_text('<main>'+m.MARKER+'</main>')
            (a/'data').mkdir()
            ids=[str(uuid.uuid4()) for _ in range(4)]
            cat={'schema':'living-book.campaign-catalog/v1','updated_at':'2026-12-27','service_base':m.BASE,'campaigns':[{'id':'one','slug':'one','title':'Shared <title>','goal':'Goal','description':'Details','service_id':ids[0],'missions':[{'id':'first','service_id':ids[1],'title':'Mission','description':'<script>escape</script>'}]},{'id':'two','slug':'two','title':'Other','goal':'Goal','description':'Details','service_id':ids[2],'missions':[{'id':'second','service_id':ids[3],'title':'Other mission','description':'Text'}]}]}
            catalog=a/'data/campaigns.json';catalog.write_text(json.dumps(cat))
            def bind(p, selected):
                cfg={'schema':'living-book.campaign-bindings/v1','book_id':p.name,'catalog':'projects/a/data/campaigns.json','surface':'site/campaigns.html','groups':[{'id':'actions','title':'Actions','campaigns':selected}]}
                (p/'projections/campaign-bindings.json').write_text(json.dumps(cfg));return cfg
            bind(a,[ids[0],ids[2]]);bind(b,[ids[0]])
            _,ah,ac,am=m.render(a);_,bh,bc,bm=m.render(b)
            self.assertEqual((ac,am,bc,bm),(2,2,1,1))
            shared=m.BASE+'/campaign/'+ids[0]+'?mission_id='+ids[1]
            self.assertIn(shared,ah);self.assertIn(shared,bh);self.assertNotIn(ids[2],bh)
            self.assertIn('&lt;script&gt;escape&lt;/script&gt;',bh);self.assertNotIn('<script>',bh)
            cfg=bind(b,[ids[0]])
            cfg['presentations']={ids[0]:{'title':'Local campaign','intro':'Local <context>','missions':{ids[1]:{'title':'Local mission','intro':'Local invitation'}}}}
            (b/'projections/campaign-bindings.json').write_text(json.dumps(cfg))
            _,local,_,_=m.render(b)
            self.assertIn('Local mission',local);self.assertIn('Local &lt;context&gt;',local)
            self.assertIn('Intitulé commun : Mission',local);self.assertIn('&lt;script&gt;escape&lt;/script&gt;',local)
            self.assertIn(shared,local);self.assertNotIn('Local mission',ah)
            for presentations in ({ids[2]:{'title':'Not selected'}},{ids[0]:{'missions':{ids[3]:{'title':'Wrong campaign'}}}},{ids[0]:{'service_id':ids[2]}},{ids[0]:{'missions':{ids[1]:{'description':'Changed instruction'}}}}):
                cfg['presentations']=presentations
                (b/'projections/campaign-bindings.json').write_text(json.dumps(cfg))
                with self.assertRaises(ValueError):m.render(b)
            for bad in ([ids[0],ids[0]],[str(uuid.uuid4())]):
                bind(b,bad)
                with self.assertRaises(ValueError):m.render(b)
            bind(b,[ids[0]])
            bad=copy.deepcopy(cat);bad['campaigns'][1]['missions'][0]['service_id']=ids[1];catalog.write_text(json.dumps(bad))
            with self.assertRaises(ValueError):m.render(b)
            catalog.write_text(json.dumps(cat))
            cfg=bind(b,[ids[0]]);cfg['catalog']='../../secret.json';(b/'projections/campaign-bindings.json').write_text(json.dumps(cfg))
            with self.assertRaises(ValueError):m.render(b)

if __name__=='__main__':unittest.main()
