import { NextResponse } from "next/server";
import { assertCarrier, getCurrentCarrier, checkTeamAccess } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { z } from "zod";

const createDisputeSchema = z.object({
  billId: z.string().min(1),
  reason: z.string().min(10).max(1000),
  attachments: z
    .array(
      z.object({
        fileName: z.string().min(1),
        fileSize: z.number().int().positive(),
        fileType: z.string().optional(),
      })
    )
    .optional(),
});

export async function POST(request: Request) {
  try {
    const carrier = assertCarrier(await getCurrentCarrier(request));
    const body = await request.json();
    
    const validated = createDisputeSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: "Invalid request data", details: validated.error.issues },
        { status: 400 }
      );
    }

    const { billId, reason, attachments } = validated.data;

    const bill = await prisma.bill.findUnique({
      where: { id: billId },
      include: { team: true },
    });

    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    const hasAccess = await checkTeamAccess(carrier.id, bill.teamId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: "You do not have access to submit dispute for this bill" },
        { status: 403 }
      );
    }

    if (carrier.currentTeamId !== bill.teamId) {
      return NextResponse.json(
        { 
          error: "Please switch to the correct team before submitting this dispute",
          requiredTeamId: bill.teamId,
          currentTeamId: carrier.currentTeamId 
        },
        { status: 403 }
      );
    }

    const existingDispute = await prisma.dispute.findFirst({
      where: {
        billId,
        carrierId: carrier.id,
        status: { in: ["draft", "submitted", "pending", "reviewing"] },
      },
    });

    if (existingDispute) {
      return NextResponse.json(
        { error: "You already have an active dispute for this bill" },
        { status: 409 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const dispute = await tx.dispute.create({
          data: {
            billId,
            carrierId: carrier.id,
            teamId: bill.teamId,
            reason,
            status: "draft",
          },
        });

        let createdAttachments = [];
        if (attachments && attachments.length > 0) {
          for (const att of attachments) {
            const uploadResult = await simulateFileUpload(att);
            
            if (!uploadResult.success) {
              throw new Error(`Failed to upload attachment: ${att.fileName}`);
            }

            const attachment = await tx.attachment.create({
              data: {
                disputeId: dispute.id,
                fileName: att.fileName,
                fileSize: att.fileSize,
                fileUrl: uploadResult.url,
              },
            });
            createdAttachments.push(attachment);
          }
        }

        const submittedDispute = await tx.dispute.update({
          where: { id: dispute.id },
          data: { status: "submitted" },
          include: {
            attachments: true,
            bill: true,
          },
        });

        return {
          success: true,
          dispute: submittedDispute,
        };
      },
      {
        isolationLevel: "Serializable",
      }
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("Dispute submission error:", error);
    return NextResponse.json(
      { 
        error: error instanceof Error ? error.message : "Failed to submit dispute",
        details: process.env.NODE_ENV === "development" ? String(error) : undefined
      },
      { status: 500 }
    );
  }
}

async function simulateFileUpload(file: {
  fileName: string;
  fileSize: number;
  fileType?: string;
}): Promise<{ success: boolean; url: string; error?: string }> {
  await new Promise((resolve) => setTimeout(resolve, 100));

  if (file.fileSize > 10 * 1024 * 1024) {
    return {
      success: false,
      url: "",
      error: "File too large",
    };
  }

  const allowedTypes = [".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"];
  const ext = file.fileName.toLowerCase().slice(file.fileName.lastIndexOf("."));
  
  if (ext && !allowedTypes.includes(ext)) {
    return {
      success: false,
      url: "",
      error: "File type not allowed",
    };
  }

  return {
    success: true,
    url: `https://storage.example.com/disputes/${Date.now()}/${encodeURIComponent(file.fileName)}`,
  };
}

export async function GET(request: Request) {
  try {
    const carrier = assertCarrier(await getCurrentCarrier(request));
    
    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get("teamId") || carrier.currentTeamId;

    if (!teamId) {
      return NextResponse.json({ error: "No team selected" }, { status: 400 });
    }

    const hasAccess = await checkTeamAccess(carrier.id, teamId);
    if (!hasAccess) {
      return NextResponse.json(
        { error: "You do not have access to this team's disputes" },
        { status: 403 }
      );
    }

    const disputes = await prisma.dispute.findMany({
      where: { 
        teamId,
        carrierId: carrier.id 
      },
      include: {
        bill: true,
        attachments: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ disputes });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
