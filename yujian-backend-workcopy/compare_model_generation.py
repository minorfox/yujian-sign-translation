"""Sequential strict-checkpoint comparison; no pretrained MT5 weight download.

Official constructor's MT5 factory is replaced by config-only construction,
then ALL parameters are overwritten by the same strict task checkpoint.
Official generation_config.json is explicitly applied to the reference.
"""
import os
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
import gc,json,random,importlib.util
from pathlib import Path
from unittest.mock import patch
import numpy as np
import torch
from transformers import MT5Config,MT5ForConditionalGeneration,GenerationConfig
from api import SignLanguageTranslator
from datasets import S2T_Dataset_online
from models import Uni_Sign

root=Path(__file__).resolve().parent
out=root.parent/'artifacts/model-audit'
args=SignLanguageTranslator.__new__(SignLanguageTranslator)
args.checkpoint_path=str(root/'pretrained_weight/csl_daily_pose_only_slt.pth')
args.rgb_support=False;args.max_length=256;args.dataset='CSL_Daily'
args=args._create_args()
saved=np.load(out/'news-pose.npz',allow_pickle=False)
data=S2T_Dataset_online(args);data.pose_data={k:list(saved[k]) for k in saved.files}
src,tgt=data.collate_fn([data[0]])
src={k:v.to(device='cuda',dtype=torch.bfloat16) if torch.is_tensor(v) else v for k,v in src.items()}
spec=importlib.util.spec_from_file_location('official_models',out/'upstream-models.py')
official=importlib.util.module_from_spec(spec);spec.loader.exec_module(official)
def factory(*a,**kw):
    m=MT5ForConditionalGeneration(MT5Config.from_pretrained('pretrained_weight/mt5-base',local_files_only=True))
    m.generation_config=GenerationConfig.from_pretrained('pretrained_weight/mt5-base',local_files_only=True)
    return m
results=[]
for name,cls in [('local',Uni_Sign),('official',official.Uni_Sign)]:
    with patch.object(MT5ForConditionalGeneration,'from_pretrained',side_effect=factory):
        # Relative path also supports SentencePiece on Windows Chinese paths.
        if name=='official': official.mt5_path='pretrained_weight/mt5-base'
        m=cls(args)
    state=torch.load(args.finetune,map_location='cpu',weights_only=True)['model']
    m.load_state_dict(state,strict=True);del state
    m=m.to(device='cuda',dtype=torch.bfloat16).eval()
    with torch.inference_mode():
        pack=m(src,tgt)
        enc=m.mt5_model.encoder(inputs_embeds=pack['inputs_embeds'],attention_mask=pack['attention_mask'],return_dict=True)
        first=m.mt5_model(encoder_outputs=enc,attention_mask=pack['attention_mask'],decoder_input_ids=torch.tensor([[m.mt5_model.config.decoder_start_token_id]],device='cuda'),return_dict=True).logits
        tokens=m.generate(pack,max_new_tokens=100,num_beams=4)
        item={'name':name,'config':m.mt5_model.generation_config.to_dict(),
              'text':m.mt5_tokenizer.batch_decode(tokens,skip_special_tokens=True),
              'tokens':tokens.cpu().tolist(),
              'embeds':pack['inputs_embeds'].cpu(),'mask':pack['attention_mask'].cpu(),
              'encoder':enc.last_hidden_state.cpu(),'first_logits':first.cpu()}
    results.append(item)
    del first,enc,pack,tokens,m
    gc.collect();torch.cuda.empty_cache()
    print(name+' finished',flush=True)
report={'scope':'strict same checkpoint; official source with config-only MT5 bootstrap substitution; same cached preprocessed input','comparisons':{}}
a,b=results
for key in ['embeds','mask','encoder','first_logits']:
    report['comparisons'][key]={'equal':torch.equal(a[key],b[key]),'max_abs_diff':float((a[key]-b[key]).abs().max()),'shape':list(a[key].shape)}
keys=set(a['config'])|set(b['config'])
report['config_differences']={k:[a['config'].get(k),b['config'].get(k)] for k in keys if a['config'].get(k)!=b['config'].get(k)}
report['token_ids_equal']=a['tokens']==b['tokens']
report['outputs']=[{k:r[k] for k in ['name','text','tokens']} for r in results]
(out/'model-generation-comparison.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False),flush=True)
