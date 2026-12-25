package com.diacare.clinical;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Hands a file to the app the user picked in the share sheet. Read-only, one file at a time. */
public class ShareProvider extends ContentProvider {
  static final String AUTH = "com.diacare.clinical.share";
  static File dir(Context c) { File d = new File(c.getCacheDir(), "share"); d.mkdirs(); return d; }
  static void clear(Context c) { File[] f = dir(c).listFiles(); if (f != null) for (File x : f) if (System.currentTimeMillis() - x.lastModified() > 3600000L) x.delete(); }
  private File file(Uri u) throws FileNotFoundException {
    File f = new File(dir(getContext()), new File(String.valueOf(u.getLastPathSegment())).getName());
    if (!f.isFile()) throw new FileNotFoundException();
    return f;
  }
  static String mime(String n) {
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".pdf")) return "application/pdf";
    if (n.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    return "application/octet-stream";
  }
  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return mime(String.valueOf(u.getLastPathSegment())); }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY); }
  @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
    if (p == null) p = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
    MatrixCursor c = new MatrixCursor(p, 1);
    try {
      File f = file(u); Object[] row = new Object[p.length];
      for (int i = 0; i < p.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(p[i]) ? f.getName() : OpenableColumns.SIZE.equals(p[i]) ? (Object) f.length() : null;
      c.addRow(row);
    } catch (FileNotFoundException e) { /* empty cursor */ }
    return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String s, String[] a) { return 0; }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
