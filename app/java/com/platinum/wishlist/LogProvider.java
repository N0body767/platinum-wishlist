package com.platinum.wishlist;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * 极简文件共享 Provider：只暴露一个日志文件，供系统分享面板读取。
 * 不依赖 androidx，避免为了发一个 txt 引入整包依赖。
 */
public class LogProvider extends ContentProvider {

    public static final String AUTHORITY = "com.platinum.wishlist.logs";
    public static final String NAME = "log.txt";

    public static File dir(Context c) {
        File d = new File(c.getExternalFilesDir(null), "logs");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    public static File file(Context c) {
        return new File(dir(c), NAME);
    }

    public static Uri uri() {
        return Uri.parse("content://" + AUTHORITY + "/" + NAME);
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        return "text/plain";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
