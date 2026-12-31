import importlib.util, io, json, struct, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('host',Path(__file__).resolve().parents[1]/'native/host.py')
host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)
class HostTests(unittest.TestCase):
    def payload(self): return {'id':'test','url':'https://www.youtube.com/watch?v=aqz-KE-bpKQ','start':1.2,'end':4.4,'height':1080}
    def test_validation(self):
        self.assertEqual(host.validate(self.payload())[3],'aqz-KE-bpKQ')
        for key,val in [('url','https://www.youtube.com.evil/watch?v=aqz-KE-bpKQ'),('url','file:///etc/passwd'),('end',float('nan')),('start',True),('end',800),('height',999),('id','../foo')]:
            p=self.payload();p[key]=val
            with self.assertRaises(ValueError):host.validate(p)
    def test_protocol(self):
        b=json.dumps({'type':'status'}).encode();self.assertEqual(host.read_message(io.BytesIO(struct.pack('=I',len(b))+b)),{'type':'status'})
        for b in [b'abc',struct.pack('=I',70000),struct.pack('=I',10)+b'{}']:
            with self.assertRaises(ValueError):host.read_message(io.BytesIO(b))
    def test_unique_safe_names(self):
        a=host.filename('../../bad:/name',1,2,'id');b=host.filename('../../bad:/name',1,2,'id');self.assertNotEqual(a,b);self.assertNotIn('/',a);self.assertNotIn(':',a)
if __name__=='__main__':unittest.main()
