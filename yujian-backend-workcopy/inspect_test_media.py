"""Render evidence frames and news hand landmarks, without modifying test inputs."""
from pathlib import Path
import cv2,numpy as np,json
root=Path(__file__).resolve().parent.parent
pose=np.load(root/'artifacts/model-audit/news-pose.npz',allow_pickle=False)
cap=cv2.VideoCapture(str(root/'artifacts/news-test/signer-85-105.mp4'))
tiles=[]
for index in [50,150,250,350]:
    cap.set(cv2.CAP_PROP_POS_FRAMES,index);ok,frame=cap.read()
    if not ok:continue
    raw=frame.copy();h,w=frame.shape[:2]
    points=pose['keypoints'][index,0]*[w,h]
    for base,color in [(91,(0,255,0)),(112,(0,0,255))]:
        for finger in range(5):
            chain=[0]+list(range(1+finger*4,5+finger*4))
            for a,b in zip(chain,chain[1:]):cv2.line(frame,tuple(points[base+a].astype(int)),tuple(points[base+b].astype(int)),color,1)
        for p in points[base:base+21]:cv2.circle(frame,tuple(p.astype(int)),2,color,-1)
    tiles.append(np.hstack([raw,frame]))
cap.release()
cv2.imencode('.jpg',np.vstack(tiles))[1].tofile(root/'artifacts/model-audit/hand-overlay.jpg')
metadata=[];tiles=[]
for file in sorted((root/'artifacts/clinic-test').glob('*.mp4')):
    c=cv2.VideoCapture(str(file));fps=c.get(5);n=int(c.get(7));w=int(c.get(3));h=int(c.get(4))
    c.set(1,n//2);ok,frame=c.read();c.release()
    metadata.append({'file':file.name,'width':w,'height':h,'fps':fps,'frames':n,'seconds':n/fps})
    if ok:
        frame=cv2.resize(frame,(480,360));cv2.putText(frame,file.stem,(8,20),cv2.FONT_HERSHEY_SIMPLEX,.38,(0,0,255),1);tiles.append(frame)
if tiles:cv2.imencode('.jpg',np.hstack(tiles))[1].tofile(root/'artifacts/clinic-test/contact.jpg')
(root/'artifacts/clinic-test/media-info.json').write_text(json.dumps(metadata,indent=2),encoding='utf-8')
print(json.dumps(metadata))
