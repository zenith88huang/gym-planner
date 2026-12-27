package com.cjy.gymplanner;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Removes camera metadata without recompressing the JPEG scan data. */
final class PrivateJpeg {
    private static final byte[] ICC = "ICC_PROFILE\0".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] ADOBE = "Adobe".getBytes(StandardCharsets.US_ASCII);

    static void sanitize(InputStream source, OutputStream target, int orientation) throws IOException {
        DataInputStream input = new DataInputStream(source);
        DataOutputStream output = new DataOutputStream(target);
        if (input.readUnsignedShort() != 0xffd8) throw new IOException("not JPEG");
        output.writeShort(0xffd8);
        if (orientation >= 2 && orientation <= 8) writeOrientation(output, orientation);
        boolean sawScan = false;
        boolean inScan = false;
        while (true) {
            int marker = readMarker(input, output, inScan);
            if (marker == 0xd9) {
                if (!sawScan) throw new IOException("JPEG missing scan");
                output.writeShort(0xffd9);
                return;
            }
            if (marker < 0xc0 || marker == 0xd8 || marker == 0xff || (marker >= 0xd0 && marker <= 0xd7)) {
                throw new IOException("invalid JPEG marker");
            }
            int length = input.readUnsignedShort();
            if (length < 2) throw new IOException("invalid JPEG segment");
            byte[] segment = new byte[length - 2];
            input.readFully(segment);
            boolean metadata = (marker >= 0xe0 && marker <= 0xef) || marker == 0xfe;
            boolean color = (marker == 0xe2 && hasPrefix(segment, ICC)) ||
                    (marker == 0xee && segment.length == 12 && hasPrefix(segment, ADOBE));
            if (!metadata || color) {
                output.writeShort(0xff00 | marker);
                output.writeShort(length);
                output.write(segment);
            }
            inScan = marker == 0xda;
            sawScan |= inScan;
        }
    }

    private static int readMarker(DataInputStream input, DataOutputStream output, boolean inScan) throws IOException {
        while (true) {
            int value = input.readUnsignedByte();
            if (value != 0xff) {
                if (!inScan) throw new IOException("invalid JPEG marker prefix");
                output.writeByte(value);
                continue;
            }
            int marker;
            do { marker = input.readUnsignedByte(); } while (marker == 0xff);
            if (inScan && (marker == 0 || (marker >= 0xd0 && marker <= 0xd7))) {
                output.writeShort(0xff00 | marker);
                continue;
            }
            return marker;
        }
    }

    private static boolean hasPrefix(byte[] actual, byte[] prefix) {
        if (actual.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) if (actual[i] != prefix[i]) return false;
        return true;
    }

    private static void writeOrientation(DataOutputStream output, int orientation) throws IOException {
        output.writeShort(0xffe1);
        output.writeShort(34);
        output.write(new byte[]{'E','x','i','f',0,0,'M','M',0,42,0,0,0,8,0,1,1,18,0,3,0,0,0,1,0});
        output.writeByte(orientation);
        output.write(new byte[]{0,0,0,0,0,0});
    }
}
