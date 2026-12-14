"""Citra screening demonstratif: computer vision numerik, BUKAN model ML pendeteksi beras palsu."""
from fastapi import FastAPI,UploadFile,File,HTTPException
from PIL import Image, ImageStat, ImageFilter
from io import BytesIO
import numpy as np
app=FastAPI(title='PadiTrace - visual screening (non-ML)',version='2.0.0')
@app.get('/health')
def health():return {'ok':True,'engine':'image-statistics','trainedModel':False}
@app.post('/analyze')
async def analyze(file:UploadFile=File(...)):
    if file.content_type not in ('image/jpeg','image/png','image/webp'):raise HTTPException(400,'Format gambar tidak didukung')
    raw=await file.read()
    if len(raw)>5_000_000:raise HTTPException(413,'Gambar terlalu besar')
    try:
        im=Image.open(BytesIO(raw)).convert('RGB');im.thumbnail((600,600));arr=np.asarray(im,dtype=np.float32)
        mean=arr.mean(axis=(0,1));brightness=float(mean.mean());variation=float(arr.std(axis=(0,1)).mean())
        sharpness=float(np.asarray(im.filter(ImageFilter.FIND_EDGES)).std())
        warnings=[]
        if brightness<65:warnings.append('Foto cukup gelap; ulangi dengan pencahayaan merata.')
        if brightness>235:warnings.append('Foto terlalu terang; detail warna mungkin hilang.')
        if sharpness<9:warnings.append('Detail visual rendah; foto dekat dan fokus lebih membantu.')
        if not warnings:warnings.append('Kualitas foto cukup untuk pemeriksaan visual awal; tidak membuktikan keaslian.')
        return {'engine':'Statistik citra (computer vision tanpa model ML terlatih)','isTrainedAI':False,'label':'Indikasi visual awal — bukan keputusan keaslian','metrics':{'brightness':round(brightness,1),'colorVariation':round(variation,1),'edgeVariation':round(sharpness,1),'resolution':list(im.size)},'warnings':warnings,'requires':['Aroma: pemeriksaan manusia','Kadar air: moisture meter','Varietas dan asal: dokumen / pengujian','Pengesahan: minimal dua validator blockchain'],'disclaimer':'Tidak dapat mengidentifikasi beras palsu/varietas secara ilmiah; belum ada dataset atau validasi model.'}
    except Exception as e:raise HTTPException(400,'Berkas tidak dapat dibaca sebagai gambar') from e
