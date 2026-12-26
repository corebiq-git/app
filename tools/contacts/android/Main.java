package com.corebiq.cmcontactpro;
import android.app.*;
import android.os.*;
import android.content.*;
import android.database.Cursor;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.net.Uri;
import android.webkit.*;
import android.widget.Toast;
import org.json.JSONObject;
public class Main extends Activity {
 WebView page;
 SharedPreferences prefs;
 public void onCreate(Bundle state){
  super.onCreate(state);
  prefs=getSharedPreferences("book",0);
  page=new WebView(this);
  setContentView(page);
  page.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  page.getSettings().setJavaScriptEnabled(true);
  page.getSettings().setAllowContentAccess(false);
  page.getSettings().setAllowFileAccess(false);
  page.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}});
  page.addJavascriptInterface(new Bridge(),"Device");
  page.loadUrl("file:///android_asset/index.html");
 }
 void notice(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
 public class Bridge{
  @JavascriptInterface public String read(){return prefs.getString("list","[]");}
  @JavascriptInterface public boolean save(String s){return prefs.edit().putString("list",s).commit();}
  @JavascriptInterface public void act(String action,String n){
   runOnUiThread(()->{
    try{
     if(action.equals("pick")){startActivityForResult(new Intent(Intent.ACTION_PICK,Phone.CONTENT_URI),1);return;}
     if(!n.matches("[+]?[0-9]{3,15}"))return;
     if(action.equals("copy")){getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Phone",n));notice("Number copied");return;}
     if(action.equals("call"))startActivity(new Intent(Intent.ACTION_DIAL,Uri.parse("tel:"+n)));
     if(action.equals("wa"))startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://wa.me/"+n.replace("+",""))));
    }catch(Exception e){notice("No compatible app available");}
   });
  }
 }
 protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request!=1||result!=RESULT_OK||data==null)return;
  try(Cursor c=getContentResolver().query(data.getData(),new String[]{Phone.DISPLAY_NAME,Phone.NUMBER},null,null,null)){
   if(c!=null&&c.moveToFirst())page.evaluateJavascript("edit(-1,"+JSONObject.quote(c.getString(0))+","+JSONObject.quote(c.getString(1))+")",null);
   else notice("No number found");
  }catch(Exception e){notice("Cannot read contact. Enter it manually.");}
 }
 public void onBackPressed(){page.evaluateJavascript("back()",v->{if("false".equals(v))finish();});}
}
