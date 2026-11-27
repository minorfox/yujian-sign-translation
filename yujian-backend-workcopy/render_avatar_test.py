"""Procedural 3D avatar wave, NOT a verified sign-language motion."""
from pathlib import Path
import math
import subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'artifacts' / 'avatar-test'
OUT.mkdir(parents=True, exist_ok=True)
W, H, FPS, COUNT = 480, 640, 15, 60
skin = np.array([218, 161, 125.])
shirt = np.array([43, 111, 137.])
trousers = np.array([49, 59, 77.])
light = np.array([-0.4, 0.7, 1.]); light /= np.linalg.norm(light)
lat, lon = 12, 20
verts = np.array([[math.sin(i*math.pi/lat)*math.cos(j*2*math.pi/lon),
                   math.cos(i*math.pi/lat),
                   math.sin(i*math.pi/lat)*math.sin(j*2*math.pi/lon)]
                  for i in range(lat+1) for j in range(lon)])
faces=[]
for i in range(lat):
    for j in range(lon):
        a=i*lon+j; b=i*lon+(j+1)%lon; c=(i+1)*lon+j; d=(i+1)*lon+(j+1)%lon
        faces += [(a,c,b),(b,c,d)]
faces=np.array(faces)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',14)


def render(t):
    triangles=[]
    def sphere(center, radius, color, rotation=None):
        rotation=np.eye(3) if rotation is None else rotation
        world=(verts*np.array(radius))@rotation.T+np.array(center)
        normals=(verts/np.array(radius))@rotation.T
        normals/=np.linalg.norm(normals,axis=1)[:,None]
        for face in faces:
            normal=normals[face].mean(axis=0)
            if normal[2] < -0.1: continue
            tri=world[face]
            shade=0.55+0.45*max(0,float(normal@light))
            color3=np.clip(color*shade,0,255).astype(np.uint8)
            projected=np.stack([W/2+tri[:,0]*285,600-tri[:,1]*285],axis=1).astype(np.int32)
            triangles.append((tri[:,2].mean(),projected,tuple(int(v) for v in color3)))
    def bone(a,b,width,color):
        a,b=np.array(a),np.array(b); axis=b-a; length=np.linalg.norm(axis); axis/=length
        side=np.cross(axis,[0,0,1.]); side/=np.linalg.norm(side)
        rotation=np.stack([side,axis,np.cross(side,axis)],axis=1)
        sphere((a+b)/2,(width,length/2+width*.35,width),color,rotation)
    # Feet, trousers, torso, neck and face.
    for x in (-.095,.095):
        bone((x,.16,0),(x,.82,0),.075,trousers)
        sphere((x,.105,.045),(.085,.055,.15),np.array([31,37,45.]))
    sphere((0,.87,0),(.17,.16,.10),trousers)
    sphere((0,1.21,0),(.235,.35,.115),shirt)
    bone((0,1.43,0),(0,1.58,0),.063,skin)
    sphere((0,1.7,0),(.117,.16,.10),skin)
    sphere((0,1.785,-.005),(.12,.09,.10),np.array([43,32,29.]))
    for x in (-.115,.115): sphere((x,1.70,0),(.021,.039,.025),skin)
    # Eyes, pupils, nose, lips; front is +z.
    for x in (-.044,.044):
        sphere((x,1.729,.087),(.026,.012,.01),np.array([245,243,237.]))
        sphere((x,1.729,.098),(.009,.010,.004),np.array([35,29,25.]))
        bone((x-.02,1.75,.088),(x+.019,1.754,.088),.005,np.array([66,43,33.]))
    sphere((0,1.691,.104),(.019,.031,.025),skin)
    sphere((0,1.651,.087),(.031,.006,.009),np.array([148,76,64.]))
    # Left arm relaxed; right arm raises and waves. No linguistic label.
    bone((-.205,1.40,0),(-.29,1.13,.01),.065,shirt)
    bone((-.29,1.13,.01),(-.31,.91,.045),.042,skin)
    sphere((-.31,.865,.045),(.043,.07,.025),skin)
    rise=min(1,max(0,t/.6))
    rise=rise*rise*(3-2*rise)
    elbow=np.array([.35,1.16,.04])
    wrist=np.array([.45+.045*math.sin(t*7)*rise,1.15+.42*rise,.08])
    bone((.205,1.4,0),elbow,.063,shirt)
    bone(elbow,wrist,.040,skin)
    hand=wrist+np.array([0,.058,.01])
    sphere(hand,(.046,.065,.025),skin)
    for idx in range(4):
        x=hand[0]+(idx-1.5)*.024
        bottom=np.array([x,hand[1]+.037,hand[2]])
        top=bottom+np.array([(idx-1.5)*.008,.075-.012*abs(idx-1.5),0])
        bone(bottom,top,.009,skin)
    bone(hand+[-.035,-.008,0],hand+[-.081,.031,0],.012,skin)
    img=np.empty((H,W,3),dtype=np.uint8)
    for y in range(H): img[y]=[238-int(8*y/H),242-int(7*y/H),241-int(4*y/H)]
    cv2.ellipse(img,(W//2,584),(98,13),0,0,360,(199,209,210),-1,cv2.LINE_AA)
    for _,tri,color in sorted(triangles,key=lambda item:item[0]):
        cv2.fillConvexPoly(img,tri,color,cv2.LINE_AA)
    pil=Image.fromarray(img)
    draw=ImageDraw.Draw(pil)
    draw.text((22,18),'数字人动作测试',font=font,fill=(32,60,65))
    draw.text((22,48),'合成挥手动作 · 非经核验的手语',font=small,fill=(83,108,111))
    return np.array(pil)


if __name__=='__main__':
    import imageio_ffmpeg
    path=OUT/'avatar-wave.mp4'
    command=[imageio_ffmpeg.get_ffmpeg_exe(),'-y','-f','rawvideo','-vcodec','rawvideo',
             '-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
             '-an','-vcodec','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(path)]
    with subprocess.Popen(command,stdin=subprocess.PIPE,stderr=subprocess.DEVNULL) as encoder:
        for frame in range(COUNT):
            pixels=render(frame/FPS)
            if frame==30: Image.fromarray(pixels).save(OUT/'avatar-wave-preview.png')
            encoder.stdin.write(pixels.tobytes())
        encoder.stdin.close()
        if encoder.wait()!=0:raise RuntimeError('Video encoding failed')
    print(path,flush=True)
